import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInLeft, FadeInRight } from 'react-native-reanimated';

import { ADVANCE_MS } from '@/components/SetupHeader';
import { FeelStep, ProfileSummary, ReactsStep, ToneStep } from '@/components/SkinQuiz';
import { Icon } from '@/components/ui/Icon';
import { Button, ErrorBanner, IconButton, Screen, StepBar, Txt } from '@/components/ui/kit';
import type { SkinType } from '@/data/types';
import type { Profile } from '@/store/state';
import { useSubmit } from '@/lib/useSubmit';
import { useActions, useApp } from '@/store/AppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

const QUESTIONS = 3;

const COPY = [
  { title: 'Which shade is closest to your skin?', sub: 'Redness and marks look different on every shade, so your scan adjusts to yours.' },
  { title: 'By midday, your skin feels…', sub: 'Pick the closest one. You can change it later.' },
  { title: 'Anything your skin reacts to?', sub: "We'll keep these out of every routine we suggest." },
  { title: "You're ready to scan", sub: 'This is what your scan will use. Change it anytime in Me, Skin profile.' },
];

/** B1–B4 Skin quiz: asked once, inside the scan flow, right before the first scan. Each answer saves as you go. */
export default function SkinQuiz() {
  const { colors } = useTheme();
  const { profile } = useApp();
  const { updateProfile } = useActions();
  const { busy, error, run } = useSubmit();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [tone, setTone] = useState<number | null>(profile.tone);
  const [feel, setFeel] = useState<SkinType | null>(profile.feel);
  const [avoid, setAvoid] = useState<string[]>(profile.avoid);
  const [other, setOther] = useState('');
  const advancing = useRef(false);

  const go = (n: number) => {
    setDir(n > step ? 1 : -1);
    setStep(n);
  };
  const save = async (patch: Partial<Profile>, then: () => void) => {
    if ((await run(() => updateProfile(patch))) === undefined) return;
    then();
  };
  const back = () => (step === 0 ? router.back() : go(step - 1));

  const pickFeel = (t: SkinType) => {
    setFeel(t);
    void Haptics.selectionAsync();
    if (advancing.current) return;
    advancing.current = true;
    setTimeout(() => {
      void save({ feel: t }, () => go(2)).finally(() => (advancing.current = false));
    }, ADVANCE_MS);
  };

  const pending = other.trim();
  const avoidList = pending && !avoid.some((a) => a.toLowerCase() === pending.toLowerCase()) ? [...avoid, pending] : avoid;

  const footer = [
    <Button key="0" label="Continue" disabled={tone == null} loading={busy} onPress={() => void save({ tone }, () => go(1))} />,
    <Button key="1" label="Continue" disabled={!feel} loading={busy} onPress={() => void save({ feel }, () => go(2))} />,
    <Button
      key="2"
      label={avoidList.length ? 'Continue' : 'None that I know of'}
      variant={avoidList.length ? 'primary' : 'secondary'}
      loading={busy}
      onPress={() =>
        void save({ avoid: avoidList }, () => {
          setAvoid(avoidList);
          setOther('');
          go(3);
        })
      }
    />,
    <>
      <Button key="3" label="Start my scan" icon="center-focus-strong" loading={busy} onPress={() => void save({ done: true }, () => router.replace('/scan'))} />
      <Button key="4" label="Not now" variant="ghost" disabled={busy} onPress={() => void save({ done: true }, () => router.back())} />
    </>,
  ][step];

  const Enter = dir > 0 ? FadeInRight : FadeInLeft;

  return (
    <Screen
      keyboard={step === 2}
      edges={['top']}
      header={
        <View style={{ paddingHorizontal: space.screen, paddingTop: space.sm, paddingBottom: space.xs, flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52 }}>
          <IconButton icon={step === 0 ? 'close' : 'arrow-back'} label={step === 0 ? 'Close' : 'Go back'} onPress={back} />
          <View style={{ flex: 1 }}>
            <StepBar total={QUESTIONS} current={Math.min(step + 1, QUESTIONS)} />
          </View>
          <Txt variant="small" color="muted">
            {step < QUESTIONS ? `${step + 1} of ${QUESTIONS}` : 'Done'}
          </Txt>
        </View>
      }
      footer={footer}>
      <Animated.View key={step} entering={Enter.duration(280)} style={{ gap: space.lg }}>
        <View style={{ gap: space.sm }}>
          {step === 0 ? (
            <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.brandWash, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 5, marginBottom: 2 }}>
              <Icon name="center-focus-strong" size={14} color={colors.brandDeep} />
              <Txt variant="caption" color="brandDeep">
                Before your first scan · 3 quick questions
              </Txt>
            </View>
          ) : null}
          <Txt variant="display">{COPY[step].title}</Txt>
          <Txt variant="body" color="secondary">
            {COPY[step].sub}
          </Txt>
        </View>
        <ErrorBanner error={error} />
        {step === 0 ? (
          <ToneStep
            tone={tone}
            onPick={(i) => {
              setTone(i);
              void Haptics.selectionAsync();
            }}
          />
        ) : step === 1 ? (
          <FeelStep feel={feel} onPick={pickFeel} />
        ) : step === 2 ? (
          <ReactsStep avoid={avoid} onChange={setAvoid} other={other} onOther={setOther} />
        ) : (
          <ProfileSummary tone={tone} feel={feel} avoid={avoid} />
        )}
      </Animated.View>
    </Screen>
  );
}
