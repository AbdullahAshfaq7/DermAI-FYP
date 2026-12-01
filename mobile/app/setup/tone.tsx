import { useState } from 'react';

import { SetupHeader } from '@/components/SetupHeader';
import { ToneStep } from '@/components/SkinQuiz';
import { Button, ErrorBanner, Screen, Txt } from '@/components/ui/kit';
import { back } from '@/lib/nav';
import { useSubmit } from '@/lib/useSubmit';
import { useActions, useApp } from '@/store/AppStore';

/** Edit skin shade (from Skin profile). The first-time quiz lives in the scan flow (scan/profile). */
export default function SkinTone() {
  const { profile } = useApp();
  const { updateProfile } = useActions();
  const { busy, error, run } = useSubmit();
  const [tone, setTone] = useState<number | null>(profile.tone);

  const save = async () => {
    if ((await run(() => updateProfile({ tone }))) === undefined) return;
    back();
  };

  return (
    <Screen
      edges={['top']}
      header={<SetupHeader step={1} editing />}
      footer={<Button label="Save" disabled={tone === null} loading={busy} onPress={() => void save()} />}>
      <Txt variant="display">Your skin shade</Txt>
      <ErrorBanner error={error} />
      <ToneStep tone={tone} onPick={setTone} />
    </Screen>
  );
}
