import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Field, Txt, shadow } from '@/components/ui/kit';
import { ALLERGEN_SUGGESTIONS, FITZ_ROMAN } from '@/data/seed';
import type { SkinType } from '@/data/types';
import { fitzpatrick } from '@/theme/colors';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';

/** The six Fitzpatrick types in plain words: how the skin reacts to sun. */
export const TONES = [
  { burn: 'Always burns', tan: 'never tans' },
  { burn: 'Burns easily', tan: 'tans a little' },
  { burn: 'Sometimes burns', tan: 'tans evenly' },
  { burn: 'Rarely burns', tan: 'tans easily' },
  { burn: 'Very rarely burns', tan: 'tans deeply' },
  { burn: 'Never burns', tan: 'deeply pigmented' },
] as const;

export const TONE_NOTE = [
  'On type I skin, redness shows clearly as pink. The scan reads small changes.',
  'On type II skin, redness shows as pink and sun marks appear quickly.',
  'On type III skin, healed spots can leave brown marks. The scan watches for them.',
  'On type IV skin, redness can look brown rather than pink. The scan reads it that way.',
  'On type V skin, redness looks darker rather than pink, and marks last longer. The scan reads it that way.',
  'On type VI skin, redness and irritation look darker, not pink. The scan reads it that way.',
];

/** Text colour that reads on a given shade. */
export function toneInk(i: number): string {
  return i <= 2 ? '#3B2418' : '#FFFFFF';
}

type Hue = 'brand' | 'butter' | 'peach' | 'good';
export const FEELS: { type: SkinType; feel: string; icon: IconName; hue: Hue }[] = [
  { type: 'Dry', feel: 'Tight, sometimes flaky', icon: 'water-drop', hue: 'brand' },
  { type: 'Oily', feel: 'Shiny all over', icon: 'auto-awesome', hue: 'butter' },
  { type: 'Combination', feel: 'Shiny T-zone, normal cheeks', icon: 'contrast', hue: 'peach' },
  { type: 'Normal', feel: 'Comfortable all day', icon: 'sentiment-satisfied', hue: 'good' },
];

function useHue(h: Hue) {
  const { colors } = useTheme();
  return {
    brand: { fg: colors.brand, bg: colors.brandWash },
    butter: { fg: colors.butterDeep, bg: colors.butterWash },
    peach: { fg: colors.peachDeep, bg: colors.peachWash },
    good: { fg: colors.goodIcon, bg: colors.goodWash },
  }[h];
}

/* ───────────────────────── Step 1: shade ───────────────────────── */

function ToneHero({ tone }: { tone: number | null }) {
  if (tone == null) {
    return (
      <View style={{ height: 150, borderRadius: radius.card, overflow: 'hidden' }}>
        <LinearGradient colors={[...fitzpatrick]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1, padding: space.lg, justifyContent: 'flex-end' }}>
          <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 99, paddingHorizontal: 12, paddingVertical: 7 }}>
            <Icon name="touch-app" size={16} color="#3B2418" />
            <Txt variant="smallStrong" style={{ color: '#3B2418' }}>
              Tap the shade closest to yours
            </Txt>
          </View>
        </LinearGradient>
      </View>
    );
  }
  const ink = toneInk(tone);
  return (
    <Animated.View key={tone} entering={FadeIn.duration(220)} style={{ height: 150, borderRadius: radius.card, overflow: 'hidden', backgroundColor: fitzpatrick[tone] }}>
      <LinearGradient colors={['rgba(255,255,255,0.30)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, padding: space.lg, justifyContent: 'space-between' }}>
        <View pointerEvents="none" style={{ position: 'absolute', right: -40, top: -50, width: 180, height: 180, borderRadius: 90, backgroundColor: 'rgba(255,255,255,0.14)' }} />
        <View pointerEvents="none" style={{ position: 'absolute', right: 40, bottom: -60, width: 120, height: 120, borderRadius: 60, backgroundColor: 'rgba(255,255,255,0.08)' }} />
        <Txt variant="caption" style={{ color: ink, opacity: 0.8, letterSpacing: 1.2 }}>
          YOUR SHADE
        </Txt>
        <View>
          <Txt variant="display" style={{ color: ink, fontSize: 38, lineHeight: 42 }}>
            Type {FITZ_ROMAN[tone]}
          </Txt>
          <Txt variant="bodyStrong" style={{ color: ink }}>
            {TONES[tone].burn}, {TONES[tone].tan}
          </Txt>
        </View>
      </LinearGradient>
    </Animated.View>
  );
}

/** Shade picker: a large preview of the chosen shade, six swatches, and how the scan adapts. */
export function ToneStep({ tone, onPick }: { tone: number | null; onPick: (i: number) => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: space.lg }}>
      <ToneHero tone={tone} />
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2 }}>
        {fitzpatrick.map((hex, i) => {
          const on = tone === i;
          return (
            <Pressable
              key={hex}
              onPress={() => onPick(i)}
              hitSlop={4}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`Type ${FITZ_ROMAN[i]}, ${TONES[i].burn}, ${TONES[i].tan}`}
              style={{ alignItems: 'center', gap: 6 }}>
              <View
                style={[
                  { width: 46, height: 46, borderRadius: 23, backgroundColor: hex, alignItems: 'center', justifyContent: 'center' },
                  i === 0 && !on ? { borderWidth: 1, borderColor: colors.border } : null,
                  on ? ({ boxShadow: `0 0 0 3px ${colors.bg}, 0 0 0 5px ${colors.brand}`, transform: [{ scale: 1.08 }] } as object) : null,
                ]}>
                {on ? <Icon name="check" size={22} color={toneInk(i)} /> : null}
              </View>
              <Txt variant={on ? 'smallStrong' : 'caption'} color={on ? 'brand' : 'muted'}>
                {FITZ_ROMAN[i]}
              </Txt>
            </Pressable>
          );
        })}
      </View>
      {tone != null ? (
        <Animated.View key={tone} entering={FadeIn.duration(220)} style={{ flexDirection: 'row', gap: space.md, backgroundColor: colors.surface, borderRadius: radius.control + 2, padding: space.md + 2, ...shadow(colors) }}>
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.brandWash, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="tune" size={18} color={colors.brand} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="smallStrong">How your scan adapts</Txt>
            <Txt variant="small" color="secondary">
              {TONE_NOTE[tone]}
            </Txt>
          </View>
        </Animated.View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: 2 }}>
          <Icon name="wb-sunny" size={18} color={colors.textMuted} />
          <Txt variant="small" color="muted" style={{ flex: 1 }}>
            Compare with your inner arm, in daylight, away from tanned areas.
          </Txt>
        </View>
      )}
    </View>
  );
}

/* ───────────────────────── Step 2: feel ───────────────────────── */

function FeelTile({ f, on, onPress }: { f: (typeof FEELS)[number]; on: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const hue = useHue(f.hue);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${f.type}: ${f.feel}`}
      style={({ pressed }) => [
        {
          flexBasis: '47%',
          flexGrow: 1,
          minHeight: 158,
          padding: space.lg,
          gap: space.md,
          borderRadius: radius.card,
          borderWidth: 2,
          borderColor: on ? colors.brand : 'transparent',
          backgroundColor: on ? colors.brandWash : colors.surface,
          opacity: pressed ? 0.88 : 1,
        },
        on ? null : shadow(colors),
      ]}>
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: on ? colors.surface : hue.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={f.icon} size={24} color={hue.fg} />
      </View>
      <View style={{ position: 'absolute', top: space.md, right: space.md, width: 24, height: 24, borderRadius: 12, borderWidth: on ? 0 : 1.5, borderColor: colors.border, backgroundColor: on ? colors.brand : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {on ? <Icon name="check" size={16} color={colors.onFill} /> : null}
      </View>
      <View style={{ flex: 1, justifyContent: 'flex-end', gap: 2 }}>
        <Txt variant="heading" color={on ? 'brandDeep' : 'primary'}>
          {f.type}
        </Txt>
        <Txt variant="small" color="secondary">
          {f.feel}
        </Txt>
      </View>
    </Pressable>
  );
}

/** Skin type, described by how it feels by midday: a 2×2 grid of tiles. */
export function FeelStep({ feel, onPick }: { feel: SkinType | null; onPick: (t: SkinType) => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: space.lg }}>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm + 2 }}>
        {FEELS.map((f) => (
          <FeelTile key={f.type} f={f} on={feel === f.type} onPress={() => onPick(f.type)} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm, paddingHorizontal: 2 }}>
        <Icon name="lightbulb-outline" size={18} color={colors.textMuted} />
        <Txt variant="small" color="muted" style={{ flex: 1 }}>
          Not sure? Wash your face, leave it bare for an hour, then notice where it shines or feels tight.
        </Txt>
      </View>
    </View>
  );
}

/* ───────────────────────── Step 3: reactions ───────────────────────── */

function TogglePill({ label, on, onPress, removable }: { label: string; on: boolean; onPress: () => void; removable?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={removable ? 'button' : 'checkbox'}
      accessibilityState={removable ? undefined : { checked: on }}
      accessibilityLabel={removable ? `Remove ${label}` : label}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 40,
        paddingLeft: 12,
        paddingRight: 14,
        borderRadius: 99,
        borderWidth: 1,
        borderColor: on ? colors.brand : colors.border,
        backgroundColor: on ? colors.brand : colors.surface,
        opacity: pressed ? 0.85 : 1,
      })}>
      <Icon name={removable ? 'close' : on ? 'check' : 'add'} size={16} color={on ? colors.onFill : colors.textMuted} />
      <Txt variant="smallStrong" style={{ color: on ? colors.onFill : colors.textPrimary }}>
        {label}
      </Txt>
    </Pressable>
  );
}

/** Ingredients to keep out of the routine: common ones as toggles, plus anything typed. */
export function ReactsStep({ avoid, onChange, other, onOther }: { avoid: string[]; onChange: (v: string[]) => void; other: string; onOther: (v: string) => void }) {
  const { colors } = useTheme();
  const toggle = (a: string) => onChange(avoid.includes(a) ? avoid.filter((x) => x !== a) : [...avoid, a]);
  const add = () => {
    const a = other.trim();
    if (a && !avoid.some((x) => x.toLowerCase() === a.toLowerCase())) onChange([...avoid, a]);
    onOther('');
  };
  const custom = avoid.filter((a) => !ALLERGEN_SUGGESTIONS.includes(a));
  return (
    <View style={{ gap: space.lg }}>
      <View style={{ gap: space.sm }}>
        <Txt variant="caption" color="muted" style={{ letterSpacing: 1 }}>
          COMMON TRIGGERS
        </Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {ALLERGEN_SUGGESTIONS.map((a) => (
            <TogglePill key={a} label={a} on={avoid.includes(a)} onPress={() => toggle(a)} />
          ))}
          {custom.map((a) => (
            <TogglePill key={a} label={a} on removable onPress={() => toggle(a)} />
          ))}
        </View>
      </View>
      <Field
        label="Something else?"
        value={other}
        onChangeText={onOther}
        placeholder="e.g. tea tree oil"
        onSubmitEditing={add}
        right={
          <Pressable onPress={add} hitSlop={10} accessibilityRole="button" accessibilityLabel="Add ingredient" disabled={!other.trim()}>
            <Icon name="add-circle" size={24} color={other.trim() ? colors.brand : colors.textMuted} />
          </Pressable>
        }
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: avoid.length ? colors.brandWash : colors.surfaceMuted, borderRadius: radius.control, padding: space.md }}>
        <Icon name={avoid.length ? 'block' : 'verified'} size={18} color={avoid.length ? colors.brandDeep : colors.textSecondary} />
        <Txt variant="small" color={avoid.length ? 'brandDeep' : 'secondary'} style={{ flex: 1 }}>
          {avoid.length ? `${avoid.length} ingredient${avoid.length === 1 ? '' : 's'} will be kept out of every routine we suggest.` : 'Nothing selected. Skip this if nothing bothers your skin.'}
        </Txt>
      </View>
    </View>
  );
}

/* ───────────────────────── Step 4: summary ───────────────────────── */

function SummaryRow({ icon, label, value, last }: { icon: IconName; label: string; value: string; last?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: space.md, paddingVertical: space.md, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.hairline }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.brandWash, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={18} color={colors.brand} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Txt variant="caption" color="muted">
          {label}
        </Txt>
        <Txt variant="bodyStrong">{value}</Txt>
      </View>
    </View>
  );
}

/** The answers in one card, ahead of the first scan. */
export function ProfileSummary({ tone, feel, avoid }: { tone: number | null; feel: SkinType | null; avoid: string[] }) {
  const { colors } = useTheme();
  const f = FEELS.find((x) => x.type === feel);
  const ink = tone == null ? colors.textPrimary : toneInk(tone);
  return (
    <View style={{ gap: space.md }}>
      <View style={[{ borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.surface }, shadow(colors, true)]}>
        <View style={{ backgroundColor: tone == null ? colors.brandWash : fitzpatrick[tone] }}>
          <LinearGradient colors={['rgba(255,255,255,0.28)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg }}>
            <View pointerEvents="none" style={{ position: 'absolute', right: -30, top: -40, width: 140, height: 140, borderRadius: 70, backgroundColor: 'rgba(255,255,255,0.14)' }} />
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.25)', borderWidth: 2, borderColor: 'rgba(255,255,255,0.6)', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="face" size={28} color={ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Txt variant="caption" style={{ color: ink, opacity: 0.8, letterSpacing: 1.2 }}>
                YOUR SKIN PROFILE
              </Txt>
              <Txt variant="title" style={{ color: ink }}>
                {tone == null ? 'Shade not set' : `Type ${FITZ_ROMAN[tone]} skin`}
              </Txt>
            </View>
          </LinearGradient>
        </View>
        <View style={{ paddingHorizontal: space.lg, paddingVertical: space.xs }}>
          <SummaryRow icon="wb-sunny" label="In the sun" value={tone == null ? 'Not set' : `${TONES[tone].burn}, ${TONES[tone].tan}`} />
          <SummaryRow icon={f?.icon ?? 'water-drop'} label="Skin feels" value={f ? `${f.type} · ${f.feel}` : 'Not set'} />
          <SummaryRow icon="block" label="Kept out of routines" value={avoid.length ? avoid.join(', ') : 'Nothing so far'} last />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: space.md, backgroundColor: colors.brandWash, borderRadius: radius.control + 2, padding: space.md + 2 }}>
        <Icon name="lock" size={18} color={colors.brandDeep} />
        <Txt variant="small" color="brandDeep" style={{ flex: 1 }}>
          <Txt variant="smallStrong" color="brandDeep">
            Your photos stay on your phone.
          </Txt>{' '}
          We read each one to score it, then delete our copy.
        </Txt>
      </View>
    </View>
  );
}
