import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Avatar, Button, Card, Chip, IconButton, ProgressBar, Screen, SectionTitle, Tick, Txt, shadow } from '@/components/ui/kit';
import { ConcernTile, ScoreRing, ScoreSparkline } from '@/components/skin';
import { LogoMark } from '@/components/visual';
import { CONCERN_ORDER, CONCERNS } from '@/data/seed';
import type { Scan } from '@/data/types';
import { greeting, longWeekday, time, weekdayDayMonth, firstName, daysBetween, relativeStamp } from '@/lib/format';
import { periodNow } from '@/lib/routine';
import { doctorById, focusZones, nextAppointment, previousScan, rescanIn, routineProgress, scoreHeadline, streak, todayKey } from '@/lib/selectors';
import { attempt } from '@/lib/useSubmit';
import { useActions, useApp } from '@/store/AppStore';
import { concernHue } from '@/theme/colors';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';

const SERVICE_LABEL = { video: 'Video visit', clinic: 'Clinic visit', message: 'Case review' } as const;
/** Level dots on the gradient card: warm for worse, white for mild. */
const LEVEL_DOT = { High: '#FF7A7A', Moderate: '#FFA06E', Mild: '#FFFFFF', Clear: '#B8F0D0' } as const;

/** D1 Home: skin overview (score and six concerns), today's routine, then what's coming. */
export default function Home() {
  const { colors } = useTheme();
  const s = useApp();
  const { toggleStep } = useActions();
  const now = new Date();
  const scan = s.scans[0];
  const prev = scan ? previousScan(s, scan) : undefined;
  const period = periodNow(now);
  const prog = routineProgress(s, period);
  const done = s.routineLog[todayKey()] ?? [];
  const days = streak(s);
  const appt = nextAppointment(s);
  const doctor = appt ? doctorById(s, appt.doctorId) : undefined;
  const unreadThread = s.threads.find((t) => t.unreadForPatient > 0);
  const unreadDoctor = doctorById(s, unreadThread?.doctorId);
  const due = s.settings.rescanDue ? daysBetween(now, `${s.settings.rescanDue}T09:00:00`) : null;
  const rescan = due ?? rescanIn(s);
  const lastDoctorMsg = unreadThread ? [...unreadThread.messages].reverse().find((m) => m.from === 'doctor') : undefined;
  const rescanDays = s.settings.rescanDays || 10;
  const nextScanAt = s.settings.rescanDue ? `${s.settings.rescanDue}T09:00:00` : scan ? new Date(new Date(scan.date).getTime() + rescanDays * 86400000).toISOString() : null;
  const unread = s.notifications.some((n) => !n.read);
  const delta = scan && prev ? scan.score - prev.score : null;
  const focus = scan ? focusZones(scan) : [];
  const trend = s.scans.slice(0, 6).map((x) => x.score).reverse();
  const nextStep = prog.steps.find((x) => !done.includes(x.id));
  const name = firstName(s.session?.name ?? '');
  const [tip, setTip] = useState(false);
  const openReport = (id: string) => router.push({ pathname: '/scan/results/[id]', params: { id } });

  return (
    <Screen dock>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.sm, gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <Txt variant="caption" color="muted">
            {longWeekday(now)}
          </Txt>
          <Txt variant="title">
            Good {greeting(now).toLowerCase()}
            {name ? `, ${name}` : ''}
          </Txt>
        </View>
        <IconButton icon="notifications-none" label={unread ? 'Notifications, new' : 'Notifications'} badge={unread} onPress={() => router.push('/notifications')} />
        <Pressable onPress={() => router.navigate('/me')} accessibilityRole="button" accessibilityLabel="Me">
          <Avatar name={s.session?.name ?? 'You'} size={40} tone={s.profile.tone ?? 2} uri={s.session?.avatarUrl} />
        </Pressable>
      </View>

      {scan ? (
        <Pressable
          onPress={() => openReport(scan.id)}
          accessibilityRole="button"
          accessibilityLabel={`Skin overview, ${weekdayDayMonth(scan.date)}. Score ${scan.score}, ${scoreHeadline(scan.score).toLowerCase()}.${focus.length ? ` Needs the most care: ${focus.map((z) => z.name).join(', ')}.` : ''}${delta != null ? ` ${delta >= 0 ? 'Up' : 'Down'} ${Math.abs(delta)} since last scan.` : ''} View full report`}
          style={({ pressed }) => [{ borderRadius: radius.card, overflow: 'hidden', opacity: pressed ? 0.92 : 1 }, shadow(colors, true)]}>
          <LinearGradient colors={[colors.brand, colors.brandAlt]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: space.lg + 2, gap: space.lg }}>
            {/* Soft light blooms for depth; purely decorative. */}
            <View pointerEvents="none" style={{ position: 'absolute', width: 230, height: 230, borderRadius: 115, right: -80, top: -90, backgroundColor: 'rgba(255,255,255,0.10)' }} />
            <View pointerEvents="none" style={{ position: 'absolute', width: 150, height: 150, borderRadius: 75, left: -60, bottom: -80, backgroundColor: 'rgba(255,255,255,0.07)' }} />

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Txt variant="caption" style={{ color: 'rgba(255,255,255,0.85)', letterSpacing: 1.2 }}>
                SKIN OVERVIEW
              </Txt>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Icon name="event" size={13} color="#FFFFFF" />
                <Txt variant="caption" style={{ color: '#FFFFFF' }}>
                  {weekdayDayMonth(scan.date)}
                </Txt>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
              <ScoreRing score={scan.score} size={100} onDark />
              <View style={{ flex: 1, gap: space.sm }}>
                <Txt variant="heading" style={{ color: '#FFFFFF', fontSize: 19, lineHeight: 23 }}>
                  {scoreHeadline(scan.score)}
                </Txt>
                {focus.length ? (
                  <View style={{ gap: 6 }}>
                    <Txt variant="caption" style={{ color: 'rgba(255,255,255,0.8)' }}>
                      Needs the most care
                    </Txt>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {focus.slice(0, 3).map((z) => (
                        <View
                          key={z.name}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 }}>
                          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: LEVEL_DOT[z.level] }} />
                          <Txt variant="caption" style={{ color: '#FFFFFF' }}>
                            {z.name}
                          </Txt>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : (
                  <Txt variant="small" style={{ color: 'rgba(255,255,255,0.9)' }}>
                    Every zone reads clear.
                  </Txt>
                )}
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingTop: space.md, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.22)' }}>
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <ScoreSparkline values={trend} />
                <View>
                  <Txt variant="smallStrong" style={{ color: '#FFFFFF' }}>
                    {delta == null ? 'First scan' : delta === 0 ? 'No change' : `${delta > 0 ? '+' : ''}${delta} points`}
                  </Txt>
                  <Txt variant="caption" style={{ color: 'rgba(255,255,255,0.8)' }}>
                    {delta == null ? 'Your baseline is set' : 'since your last scan'}
                  </Txt>
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: '#FFFFFF', borderRadius: 99, paddingLeft: 14, paddingRight: 8, paddingVertical: 8 }}>
                <Txt variant="smallStrong" style={{ color: '#1F4F9F' }}>
                  Full report
                </Txt>
                <Icon name="chevron-right" size={18} color="#1F4F9F" />
              </View>
            </View>
          </LinearGradient>
        </Pressable>
      ) : (
        <View style={[{ borderRadius: radius.card, overflow: 'hidden' }, shadow(colors, true)]}>
          <LinearGradient colors={[colors.brand, colors.brandAlt]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: space.lg + 2, gap: space.sm }}>
            <View style={{ position: 'absolute', right: -18, top: -10, opacity: 0.22 }}>
              <LogoMark size={150} />
            </View>
            <Txt variant="caption" style={{ color: 'rgba(255,255,255,0.85)' }}>
              STEP 1 OF YOUR SKIN JOURNEY
            </Txt>
            <Txt variant="title" style={{ color: '#FFFFFF' }}>
              Take your first{'\n'}skin scan
            </Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.sm }}>
              {tip ? (
                <View
                  accessibilityLiveRegion="polite"
                  style={[{ position: 'absolute', left: 0, right: 0, bottom: '100%', marginBottom: space.sm, backgroundColor: colors.surface, borderRadius: radius.control, padding: space.md }, shadow(colors, true)]}>
                  <Txt variant="small">30 seconds with your front camera. We read acne, redness, pores, dark spots and more.</Txt>
                  <View style={{ position: 'absolute', bottom: -6, left: 152, width: 12, height: 12, backgroundColor: colors.surface, transform: [{ rotate: '45deg' }] }} />
                </View>
              ) : null}
              <Button label="Scan my skin" icon="center-focus-strong" variant="light" compact onPress={() => router.push('/scan')} />
              <Pressable
                onPress={() => setTip((v) => !v)}
                accessibilityRole="button"
                accessibilityLabel="How the scan works"
                accessibilityState={{ expanded: tip }}
                hitSlop={8}
                style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
                <Icon name={tip ? 'close' : 'info-outline'} size={20} color="#FFFFFF" />
              </Pressable>
            </View>
          </LinearGradient>
        </View>
      )}

      <View style={{ gap: space.sm }}>
        {scan ? null : <SectionTitle title="Your skin overview" />}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {CONCERN_ORDER.map((k) => (
            <ConcernTile key={k} k={k} reading={scan?.concerns[k]} onPress={scan ? () => router.push({ pathname: '/scan/concern/[key]', params: { key: k, scan: scan.id } }) : () => router.push('/scan')} />
          ))}
        </View>
        {scan ? null : (
          <Txt variant="caption" color="muted" align="center">
            Your first scan fills these in.
          </Txt>
        )}
      </View>

      {prog.total ? (
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Pressable onPress={() => router.navigate('/routine')} accessibilityRole="button" style={{ flex: 1 }}>
              <Txt variant="bodyStrong">{period === 'pm' ? "Tonight's routine" : "This morning's routine"}</Txt>
              <Txt variant="caption" color="muted">
                {prog.done === prog.total ? 'All done for today' : `${prog.done} of ${prog.total} done`}
              </Txt>
            </Pressable>
            {days > 0 ? <Chip tone="butter" icon="local-fire-department" label={`${days} day${days === 1 ? '' : 's'}`} /> : null}
          </View>
          <View style={{ marginTop: space.md }}>
            <ProgressBar value={(prog.done / prog.total) * 100} color={colors.brand} />
          </View>
          <View style={{ marginTop: space.sm }}>
            {prog.steps.slice(0, 3).map((st) => {
              const isDone = done.includes(st.id);
              return (
                <View key={st.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 44 }}>
                  <Tick
                    on={isDone}
                    size={24}
                    label={st.title}
                    onPress={() => {
                      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      attempt(toggleStep(st.id));
                    }}
                  />
                  <Txt variant={isDone ? 'body' : 'bodyStrong'} color={isDone ? 'muted' : 'primary'} style={[{ flex: 1 }, isDone && { textDecorationLine: 'line-through' }]}>
                    {st.title}
                  </Txt>
                  {nextStep?.id === st.id ? (
                    <Txt variant="caption" color="muted">
                      Next
                    </Txt>
                  ) : null}
                </View>
              );
            })}
          </View>
        </Card>
      ) : null}

      {appt && doctor ? (
        <Card tone="clinician" onPress={() => router.push({ pathname: '/booked/[id]', params: { id: appt.id } })} label={`${doctor.name}, ${SERVICE_LABEL[appt.service]}`}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Avatar name={doctor.name} size={34} tone={doctor.tone} uri={doctor.photoUrl} />
            <View style={{ flex: 1 }}>
              <Txt variant="bodyStrong">{doctor.name}</Txt>
              <Txt variant="small" color="secondary">
                {appt.service === 'message' ? 'Case review, reply within 24 hrs' : `${SERVICE_LABEL[appt.service]}, ${weekdayDayMonth(appt.start)}, ${time(appt.start)}`}
              </Txt>
            </View>
            <Icon name="chevron-right" size={22} color={colors.textMuted} />
          </View>
        </Card>
      ) : null}

      {unreadThread ? (
        <Pressable
          onPress={() => router.push({ pathname: '/thread/[id]', params: { id: unreadThread.id } })}
          accessibilityRole="button"
          accessibilityLabel={`${unreadThread.unreadForPatient} new message${unreadThread.unreadForPatient === 1 ? '' : 's'} from ${unreadDoctor?.name ?? 'your dermatologist'}${lastDoctorMsg ? `: ${lastDoctorMsg.text}` : ''}`}
          style={({ pressed }) => [{ backgroundColor: colors.surface, borderRadius: radius.card, padding: space.lg, gap: space.md, opacity: pressed ? 0.9 : 1 }, shadow(colors)]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.brand }} />
            <Txt variant="caption" color="brand" style={{ letterSpacing: 1, flex: 1 }}>
              {unreadThread.unreadForPatient > 1 ? `${unreadThread.unreadForPatient} NEW MESSAGES` : 'NEW MESSAGE'}
            </Txt>
            {lastDoctorMsg ? (
              <Txt variant="caption" color="muted">
                {relativeStamp(lastDoctorMsg.at, now)}
              </Txt>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <View>
              <Avatar name={unreadDoctor?.name ?? 'Doctor'} size={46} tone={unreadDoctor?.tone ?? 3} uri={unreadDoctor?.photoUrl} />
              <View style={{ position: 'absolute', right: -3, bottom: -3, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: colors.brand, borderWidth: 2, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
                <Txt variant="caption" style={{ color: colors.onFill, fontSize: 10, lineHeight: 12 }}>
                  {unreadThread.unreadForPatient}
                </Txt>
              </View>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="bodyStrong">{unreadDoctor?.name ?? 'Your dermatologist'}</Txt>
              <Txt variant="small" color="secondary" numberOfLines={2}>
                {lastDoctorMsg?.text || 'Sent you a message about your case.'}
              </Txt>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            {lastDoctorMsg?.note ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.goodWash, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Icon name="assignment" size={13} color={colors.goodIcon} />
                <Txt variant="caption" style={{ color: colors.goodIcon }}>
                  Care plan update
                </Txt>
              </View>
            ) : unreadThread.caseNumber ? (
              <View style={{ backgroundColor: colors.surfaceMuted, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Txt variant="caption" color="secondary">
                  Case {unreadThread.caseNumber}
                </Txt>
              </View>
            ) : null}
            <View style={{ flex: 1 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: colors.brandWash, borderRadius: 99, paddingLeft: 12, paddingRight: 6, paddingVertical: 6 }}>
              <Txt variant="smallStrong" color="brandDeep">
                Reply
              </Txt>
              <Icon name="chevron-right" size={18} color={colors.brandDeep} />
            </View>
          </View>
        </Pressable>
      ) : null}

      {scan ? <SinceLastScan scan={scan} prev={prev} nextScanAt={nextScanAt} rescan={rescan} doctorAsked={!!s.settings.rescanDue} /> : null}
    </Screen>
  );
}

/** What moved between the last two scans (the three biggest changes), with the next scan date underneath. Lower is better for every concern. */
function SinceLastScan({ scan, prev, nextScanAt, rescan, doctorAsked }: { scan: Scan; prev?: Scan; nextScanAt: string | null; rescan: number | null; doctorAsked: boolean }) {
  const { colors } = useTheme();
  const due = rescan == null || rescan <= 0;
  const changes = prev
    ? CONCERN_ORDER.map((k) => ({ k, now: scan.concerns[k].pct, d: scan.concerns[k].pct - prev.concerns[k].pct }))
        .sort((a, b) => Math.abs(b.d) - Math.abs(a.d))
        .slice(0, 3)
    : [];
  const when = due ? 'Due now' : rescan === 1 ? 'Tomorrow' : `In ${rescan} days`;

  return (
    <View style={[{ backgroundColor: colors.surface, borderRadius: radius.card, padding: space.lg, gap: space.md }, shadow(colors)]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <Txt variant="bodyStrong">Since your last scan</Txt>
          <Txt variant="caption" color="muted">
            {prev ? `${weekdayDayMonth(prev.date)} → ${weekdayDayMonth(scan.date)}` : 'Your next scan shows what changed'}
          </Txt>
        </View>
        {prev ? (
          <Pressable onPress={() => router.push('/progress')} hitSlop={8} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Txt variant="smallStrong" color="brand">
              Progress
            </Txt>
            <Icon name="chevron-right" size={18} color={colors.brand} />
          </Pressable>
        ) : null}
      </View>

      {changes.map(({ k, now, d }) => {
        const better = d < 0;
        const tone = d === 0 ? colors.textMuted : better ? colors.goodIcon : colors.actIcon;
        const wash = d === 0 ? colors.surfaceMuted : better ? colors.goodWash : colors.actWash;
        return (
          <Pressable
            key={k}
            onPress={() => router.push({ pathname: '/scan/concern/[key]', params: { key: k, scan: scan.id } })}
            accessibilityRole="button"
            accessibilityLabel={`${CONCERNS[k].label}, ${now} percent, ${d === 0 ? 'no change' : `${better ? 'down' : 'up'} ${Math.abs(d)} points`}`}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, opacity: pressed ? 0.7 : 1 })}>
            <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: `${concernHue[k]}22`, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={CONCERNS[k].icon as IconName} size={17} color={concernHue[k]} />
            </View>
            <View style={{ flex: 1, gap: 5 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Txt variant="smallStrong">{CONCERNS[k].label}</Txt>
                <Txt variant="caption" color="muted">
                  {now}%
                </Txt>
              </View>
              <ProgressBar value={now} color={concernHue[k]} track={`${concernHue[k]}1F`} />
            </View>
            <View style={{ minWidth: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: wash, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 4 }}>
              <Icon name={d === 0 ? 'remove' : better ? 'arrow-downward' : 'arrow-upward'} size={13} color={tone} />
              <Txt variant="caption" style={{ color: tone }}>
                {Math.abs(d)}
              </Txt>
            </View>
          </Pressable>
        );
      })}

      <Pressable
        onPress={() => router.push('/scan')}
        accessibilityRole="button"
        accessibilityLabel={`Next scan ${when}${nextScanAt ? `, ${weekdayDayMonth(nextScanAt)}` : ''}. Scan my skin`}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: 2, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.hairline, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.brandWash, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={doctorAsked ? 'medical-services' : 'event'} size={17} color={colors.brand} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt variant="smallStrong">
            Next scan · {when}
          </Txt>
          <Txt variant="caption" color="muted">
            {doctorAsked ? 'Your dermatologist asked for this one' : nextScanAt ? `${weekdayDayMonth(nextScanAt)}, same light as last time` : 'Same light as last time'}
          </Txt>
        </View>
        {due ? (
          <View style={{ backgroundColor: colors.brand, borderRadius: 99, paddingHorizontal: 14, paddingVertical: 7 }}>
            <Txt variant="smallStrong" style={{ color: colors.onFill }}>
              Scan now
            </Txt>
          </View>
        ) : (
          <Icon name="chevron-right" size={20} color={colors.textMuted} />
        )}
      </Pressable>
    </View>
  );
}
