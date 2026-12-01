import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScoreRing } from '@/components/skin';
import { Icon } from '@/components/ui/Icon';
import { Button, EmptyState, IconButton, LoadingState, ProgressBar, Screen, StatusPill, TopBar, Txt, levelTone, shadow } from '@/components/ui/kit';
import { FaceMap, MapTag, ScanPhoto } from '@/components/visual';
import { CONCERNS } from '@/data/seed';
import type { ConcernKey, Scan, ZoneKey } from '@/data/types';
import { rankedConcerns } from '@/lib/analysis';
import { dayMonth, monthName, time } from '@/lib/format';
import { useLocalPhotos } from '@/lib/localPhotos';
import { exportReport } from '@/lib/report';
import { concernLine, glanceText, keyInsights, recommendations, type Rec } from '@/lib/reportText';
import { photoFor, previousScan, scanById, useCountUp, zoneName } from '@/lib/selectors';
import { useApp, useRefreshIfMissing } from '@/store/AppStore';
import { concernHue, nightColors } from '@/theme/colors';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';

function close() {
  if (router.canDismiss()) router.dismissTo('/home');
  else router.replace('/home');
}

/** "1 December 2026" */
const longDate = (iso: string) => `${new Date(iso).getDate()} ${monthName(iso)} ${new Date(iso).getFullYear()}`;

const RANK = { Clear: 0, Mild: 1, Moderate: 2, High: 3 } as const;
const MAP_H = 200;
const TAG_POS: Record<ZoneKey, object> = {
  forehead: { right: 12, top: 18 },
  nose: { right: 10, top: 84 },
  leftCheek: { left: 10, top: 106 },
  rightCheek: { right: 10, top: 122 },
  chin: { right: 14, bottom: 12 },
};


function Fact({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View style={{ width: '50%', paddingRight: space.sm, gap: 1 }}>
      <Txt variant="caption" color="muted">
        {label}
      </Txt>
      <Txt variant="bodyStrong">{value}</Txt>
      {sub ? (
        <Txt variant="caption" color="secondary">
          {sub}
        </Txt>
      ) : null}
    </View>
  );
}

/** A concern in the report: icon, level, the percentage, a bar and one line of what it means. */
function ReportTile({ k, scan, onPress }: { k: ConcernKey; scan: Scan; onPress: () => void }) {
  const { colors } = useTheme();
  const r = scan.concerns[k];
  const hue = concernHue[k];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${CONCERNS[k].label}, ${r.pct} percent, ${r.level}. ${concernLine(scan, k)}`}
      style={({ pressed }) => [{ flexBasis: '47%', flexGrow: 1, backgroundColor: colors.surface, borderRadius: radius.card, padding: space.md + 2, gap: space.sm, opacity: pressed ? 0.85 : 1 }, shadow(colors)]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: `${hue}1F`, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={CONCERNS[k].icon} size={20} color={hue} />
        </View>
        <StatusPill label={r.level} tone={levelTone(r.level)} />
      </View>
      <Txt variant="small" color="secondary" style={{ marginTop: 2 }}>
        {CONCERNS[k].label}
      </Txt>
      <Txt variant="number" style={{ fontSize: 30, lineHeight: 32 }}>
        {r.pct}
        <Txt variant="small" color="muted">
          %
        </Txt>
      </Txt>
      <ProgressBar value={r.pct} color={hue} track={`${hue}1F`} />
      <Txt variant="caption" color="secondary" numberOfLines={2}>
        {concernLine(scan, k)}
      </Txt>
    </Pressable>
  );
}

function RecRow({ rec, last, onPress }: { rec: Rec; last: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const tint = {
    brand: [colors.brandWash, colors.brand],
    peach: [colors.peachWash, colors.peachDeep],
    butter: [colors.butterWash, colors.butterDeep],
    good: [colors.goodWash, colors.goodIcon],
    act: [colors.actWash, colors.actIcon],
  }[rec.hue];
  // Concern tips take that concern's colour, like its tile above.
  if (rec.concern) {
    tint[0] = `${concernHue[rec.concern]}1F`;
    tint[1] = concernHue[rec.concern];
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${rec.title}. ${rec.subtitle}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md + 2, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.hairline, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: tint[0], alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={rec.icon} size={22} color={tint[1]} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="bodyStrong">{rec.title}</Txt>
        <Txt variant="small" color="secondary" numberOfLines={2}>
          {rec.subtitle}
        </Txt>
      </View>
      <Icon name="chevron-right" size={22} color={colors.textMuted} />
    </Pressable>
  );
}

/** C5 Results: the score on the brand gradient, where on the face, all six concerns worst first, then the routine and the PDF report. */
export default function Results() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const state = useApp();
  const scan = scanById(state, id);
  const checking = useRefreshIfMissing(!scan);
  const score = useCountUp(scan?.score ?? 0, fresh === '1');
  const [w, setW] = useState(0);
  const [exporting, setExporting] = useState(false);
  const photos = useLocalPhotos(state.session?.id);

  if (!scan) {
    return (
      <Screen header={<TopBar left="close" onLeft={close} />}>
        {checking ? (
          <LoadingState label="Loading scan" />
        ) : (
          <EmptyState icon="history" title="This scan isn't here any more" body="It may have been deleted. Your other scans are in Scan history." action="Scan history" onAction={() => router.replace('/history')} />
        )}
      </Screen>
    );
  }

  const prev = previousScan(state, scan);
  const delta = prev ? scan.score - prev.score : null;
  const ranked = rankedConcerns(scan);
  const notable = ranked.filter((k) => scan.concerns[k].level !== 'Clear').slice(0, 3);
  const tagged = (Object.keys(scan.zones) as ZoneKey[]).filter((z) => RANK[scan.zones[z]] >= 2).slice(0, 2);
  const open = (key: ConcernKey) => router.push({ pathname: '/scan/concern/[key]', params: { key, scan: scan.id } });
  const share = () =>
    Share.share({
      message: `My DermAI skin scan, ${dayMonth(scan.date)}: ${scan.score}/100. ${notable
        .map((k) => `${CONCERNS[k].label} ${scan.concerns[k].level.toLowerCase()}`)
        .join(', ')}. DermAI gives guidance, not a diagnosis.`,
    });
  const seeRoutine = () => {
    close();
    router.navigate('/routine');
  };
  const download = async () => {
    setExporting(true);
    try {
      await exportReport(state, scan);
    } finally {
      setExporting(false);
    }
  };

  const local = photos;
  const insights = keyInsights(scan, prev, state.profile);
  const recs = recommendations(scan, state.settings.rescanDays || 10);
  const st = scan.insights?.skinType;
  const skinType = state.profile.feel ?? st?.type ?? 'Not set';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top }}>
        <TopBar left="close" onLeft={close} title="Your skin scan" right={<IconButton icon="ios-share" label="Share results" onPress={() => void share()} />} />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.screen, paddingTop: space.xs, gap: space.md, paddingBottom: insets.bottom + space.xl }}>
        {/* Summary: photo, score, skin type, date */}
        <View style={[{ backgroundColor: colors.surface, borderRadius: radius.card, padding: space.lg, gap: space.lg }, shadow(colors, true)]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
            <ScanPhoto uri={photoFor(scan, local)} tone={scan.photoTone} style={{ width: 96, height: 96, borderRadius: 22 }} />
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="caption" color="brand" style={{ letterSpacing: 1.2 }}>
                {prev ? 'LATEST SCAN' : 'FIRST SCAN'}
              </Txt>
              <Txt variant="small" color="secondary">
                Overall skin score
              </Txt>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.xs }} accessibilityLabel={`Skin score ${scan.score} out of 100`}>
                <ScoreRing score={score} size={84} />
                {delta != null ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: delta >= 0 ? colors.goodWash : colors.actWash, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 4 }}>
                    <Icon name={delta >= 0 ? 'trending-up' : 'trending-down'} size={14} color={delta >= 0 ? colors.goodIcon : colors.actIcon} />
                    <Txt variant="caption" style={{ color: delta >= 0 ? colors.goodIcon : colors.actIcon }}>
                      {`${delta >= 0 ? '+' : ''}${delta}`}
                    </Txt>
                  </View>
                ) : null}
              </View>
            </View>
          </View>
          <View style={{ height: 1, backgroundColor: colors.hairline }} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md }}>
            <Fact label="Skin type" value={skinType} sub={st && st.type !== state.profile.feel ? `Photo leans ${st.type.toLowerCase()}` : undefined} />
            <Fact label="Scan date" value={longDate(scan.date)} sub={time(scan.date)} />
            <Fact label="Confidence" value={`${scan.confidence ?? 80}%`} sub={scan.quality === 'dim' ? 'Photo was a little dim' : 'Good light'} />
            <Fact label="Since last scan" value={delta == null ? 'First scan' : `${delta >= 0 ? '+' : ''}${delta} points`} sub={prev ? dayMonth(prev.date) : undefined} />
          </View>
        </View>

        {/* At a glance */}
        <Txt variant="title" style={{ marginTop: space.sm }}>
          Your skin at a glance
        </Txt>
        <View style={{ backgroundColor: colors.brandWash, borderRadius: radius.card, padding: space.lg }}>
          <Txt variant="body" style={{ color: colors.textPrimary, lineHeight: 24 }}>
            {glanceText(scan)}
          </Txt>
        </View>

        {/* Six concerns */}
        <Txt variant="title" style={{ marginTop: space.sm }}>
          Skin overview
        </Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {ranked.map((k) => (
            <ReportTile key={k} k={k} scan={scan} onPress={() => open(k)} />
          ))}
        </View>

        {/* Where on the face */}
        <View style={[{ borderRadius: radius.card, backgroundColor: nightColors.bg, padding: space.md, gap: space.xs, marginTop: space.xs }, shadow(colors)]}>
          <Txt variant="smallStrong" style={{ color: nightColors.textPrimary }}>
            Where on your face
          </Txt>
          <Txt variant="caption" style={{ color: nightColors.textSecondary }}>
            Tap a zone to see what was found there.
          </Txt>
          <View style={{ height: MAP_H, marginTop: space.xs }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
            {w ? <FaceMap zones={scan.zones} width={w} height={MAP_H} density={22} onZonePress={(z) => open(ranked.find((k) => scan.where[k]?.includes(z)) ?? ranked[0])} /> : null}
            {tagged.map((z) => (
              <MapTag key={z} label={zoneName(z)} level={scan.zones[z]} style={TAG_POS[z]} />
            ))}
          </View>
        </View>

        {/* Key insights */}
        <Txt variant="title" style={{ marginTop: space.sm }}>
          Key insights
        </Txt>
        <View style={{ gap: space.sm }}>
          {insights.map((t) => (
            <View key={t} style={[{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md, backgroundColor: colors.surface, borderRadius: radius.control + 4, padding: space.md + 2 }, shadow(colors)]}>
              <Icon name="auto-awesome" size={20} color={colors.brand} />
              <Txt variant="body" style={{ flex: 1 }}>
                {t}
              </Txt>
            </View>
          ))}
        </View>

        {/* Recommendations */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.sm }}>
          <Txt variant="title">Recommendations</Txt>
          <Pressable onPress={seeRoutine} hitSlop={8} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Txt variant="smallStrong" color="brand">
              Routine
            </Txt>
            <Icon name="chevron-right" size={18} color={colors.brand} />
          </Pressable>
        </View>
        <View style={[{ backgroundColor: colors.surface, borderRadius: radius.card, paddingHorizontal: space.lg }, shadow(colors)]}>
          {recs.map((r, i) => (
            <RecRow
              key={r.key}
              rec={r}
              last={i === recs.length - 1}
              onPress={() => (r.concern ? open(r.concern) : r.href === '/doctors' ? router.push('/doctors') : seeRoutine())}
            />
          ))}
        </View>

        <View style={{ gap: space.sm, marginTop: space.sm }}>
          <Button label="See my routine" icon="spa" onPress={seeRoutine} />
          <Button label="Download report (PDF)" icon="picture-as-pdf" variant="secondary" loading={exporting} onPress={() => void download()} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.surfaceMuted, borderRadius: radius.control, padding: space.md }}>
          <Icon name="info-outline" size={18} color={colors.textMuted} />
          <Txt variant="caption" color="muted" style={{ flex: 1 }}>
            For guidance only, not a medical diagnosis. See a dermatologist for anything painful, spreading or changing.
          </Txt>
        </View>
      </ScrollView>
    </View>
  );
}
