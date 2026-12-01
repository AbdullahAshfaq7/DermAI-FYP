import { Pressable, View } from 'react-native';
import Svg, { Circle, Defs, Polyline, LinearGradient as SvgGradient, Stop } from 'react-native-svg';

import { Icon, type IconName } from '@/components/ui/Icon';
import { ProgressBar, Txt, shadow } from '@/components/ui/kit';
import { CONCERNS } from '@/data/seed';
import type { ConcernKey, ConcernReading } from '@/data/types';
import { concernHue } from '@/theme/colors';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';

/** Score in a gradient ring, like a fitness ring: fuller is better. */
export function ScoreRing({ score, size, onDark }: { score: number; size: number; onDark?: boolean }) {
  const { colors } = useTheme();
  const stroke = 9;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Defs>
          <SvgGradient id="scoreRing" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors.brand} />
            <Stop offset="1" stopColor={colors.brandAlt} />
          </SvgGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={onDark ? 'rgba(255,255,255,0.25)' : colors.surfaceMuted} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={onDark ? '#FFFFFF' : 'url(#scoreRing)'}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${(c * score) / 100} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Txt variant="number" style={{ fontSize: 28, lineHeight: 30, color: onDark ? '#FFFFFF' : colors.textPrimary }}>
        {score}
      </Txt>
      <Txt variant="caption" style={{ color: onDark ? 'rgba(255,255,255,0.85)' : colors.textMuted }}>
        Score
      </Txt>
    </View>
  );
}

/** A tiny white trend line of scores, oldest to newest, for dark/gradient surfaces. */
export function ScoreSparkline({ values, width = 64, height = 24 }: { values: number[]; width?: number; height?: number }) {
  if (values.length < 2) return null;
  const pad = 3;
  const min = Math.min(...values);
  const span = Math.max(Math.max(...values) - min, 4);
  const pts = values.map((v, i) => [pad + (i * (width - pad * 2)) / (values.length - 1), height - pad - ((v - min) / span) * (height - pad * 2)] as const);
  const [lx, ly] = pts[pts.length - 1];
  return (
    <Svg width={width} height={height} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={lx} cy={ly} r={3.5} fill="#FFFFFF" />
    </Svg>
  );
}

const GRADES = [
  { roman: 'I', label: 'Mild', range: '1–5 spots' },
  { roman: 'II', label: 'Moderate', range: '6–20' },
  { roman: 'III', label: 'Severe', range: '21–50' },
  { roman: 'IV', label: 'Very severe', range: '50+' },
];

/** Acne grade on the Hayashi scale (the one ACNE04 uses), from the lesion detector's count. */
export function AcneGrade({ grade, lesions }: { grade: 0 | 1 | 2 | 3 | 4; lesions: number }) {
  const { colors } = useTheme();
  const hue = concernHue.acne;
  return (
    <View
      accessible
      accessibilityLabel={grade ? `Acne grade ${GRADES[grade - 1].roman}, ${GRADES[grade - 1].label}. ${lesions} spots found.` : 'No active acne spots found.'}
      style={[{ backgroundColor: colors.surface, borderRadius: radius.card, padding: space.lg, gap: space.md }, shadow(colors)]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: `${hue}1F`, alignItems: 'center', justifyContent: 'center' }}>
          <Txt variant="number" style={{ color: hue, fontSize: 22 }}>
            {grade ? GRADES[grade - 1].roman : '–'}
          </Txt>
        </View>
        <View style={{ flex: 1 }}>
          <Txt variant="caption" color="muted" style={{ letterSpacing: 1 }}>
            ACNE GRADE
          </Txt>
          <Txt variant="heading">{grade ? `Grade ${GRADES[grade - 1].roman} · ${GRADES[grade - 1].label}` : 'No active spots'}</Txt>
          <Txt variant="small" color="secondary">
            {lesions === 0 ? 'The detector found no spots this time.' : `${lesions} spot${lesions === 1 ? '' : 's'} found on your face`}
          </Txt>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {GRADES.map((g, i) => {
          const on = grade === i + 1;
          const passed = grade > i;
          return (
            <View key={g.roman} style={{ flex: 1, gap: 4 }}>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: passed ? hue : `${hue}26` }} />
              <Txt variant="caption" color={on ? 'primary' : 'muted'} align="center" style={on ? { fontWeight: '600' } : undefined}>
                {g.roman}
              </Txt>
              <Txt variant="caption" color="muted" align="center" style={{ fontSize: 10, lineHeight: 12 }}>
                {g.range}
              </Txt>
            </View>
          );
        })}
      </View>
      <Txt variant="caption" color="muted">
        Graded by spot count on the Hayashi scale, used by the ACNE04 dataset. A dermatologist grades in person.
      </Txt>
    </View>
  );
}

/** One concern: its own colour, how much of it the last scan saw, and the level. */
export function ConcernTile({ k, reading, onPress }: { k: ConcernKey; reading?: ConcernReading; onPress: () => void }) {
  const { colors } = useTheme();
  const hue = concernHue[k];
  const info = CONCERNS[k];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={reading ? `${info.label}, ${reading.pct} percent, ${reading.level}` : `${info.label}, not scanned yet`}
      style={({ pressed }) => [
        { flexBasis: '47%', flexGrow: 1, backgroundColor: colors.surface, borderRadius: radius.control + 2, padding: space.md, gap: space.sm, opacity: pressed ? 0.85 : 1 },
        shadow(colors),
      ]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: `${hue}22`, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={info.icon as IconName} size={18} color={hue} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt variant="smallStrong" numberOfLines={1}>
            {info.label}
          </Txt>
          {reading ? (
            <Txt variant="caption" color="muted" numberOfLines={1}>
              <Txt variant="smallStrong" style={{ color: hue }}>
                {reading.pct}%
              </Txt>{' '}
              {reading.level}
            </Txt>
          ) : (
            <Txt variant="caption" color="muted">
              Not scanned yet
            </Txt>
          )}
        </View>
      </View>
      <ProgressBar value={reading?.pct ?? 0} color={hue} track={`${hue}1F`} />
    </Pressable>
  );
}
