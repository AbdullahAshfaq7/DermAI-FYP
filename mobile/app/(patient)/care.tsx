import { router } from 'expo-router';
import { View } from 'react-native';

import { Avatar, Button, Card, Disclaimer, List, Row, Screen, StatusPill, Txt } from '@/components/ui/kit';
import { time, weekdayDayMonth } from '@/lib/format';
import { doctorById, nextAppointment } from '@/lib/selectors';
import { useApp } from '@/store/AppStore';
import { space } from '@/theme/tokens';

/** E1 Care hub: your doctor, and finding a new one. Ask DermAI is the floating chat button. */
export default function Care() {
  const s = useApp();
  const appt = nextAppointment(s);
  // The doctor you're seeing next, else the one you messaged most recently (threads come newest first).
  const thread = (appt && s.threads.find((t) => t.doctorId === appt.doctorId)) ?? s.threads[0];
  const doctor = doctorById(s, appt?.doctorId ?? thread?.doctorId);
  const city = s.profile.city || 'Lahore';
  const local = s.doctors.filter((d) => d.city === city || d.services.some((x) => x.type === 'video')).length;
  const noteThread = s.threads.find((t) => t.unreadForPatient > 0 && t.messages.some((m) => m.note));
  const lastCase = noteThread ?? s.threads[0];

  return (
    <Screen dock>
      <Txt variant="display" style={{ marginTop: space.sm }}>
        Care
      </Txt>

      {doctor ? (
        <>
          <Txt variant="heading">Your dermatologist</Txt>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Avatar name={doctor.name} tone={doctor.tone} uri={doctor.photoUrl} />
            <View style={{ flex: 1 }}>
              <Txt variant="bodyStrong">{doctor.name}</Txt>
              <Txt variant="caption" color="muted">
                {appt ? (appt.service === 'message' ? 'Case review by message' : `${weekdayDayMonth(appt.start)}, ${time(appt.start)}, ${appt.service}`) : doctor.focus}
              </Txt>
            </View>
            <Button
              label="Message"
              variant="secondary"
              compact
              onPress={() => (thread ? router.push({ pathname: '/thread/[id]', params: { id: thread.id } }) : router.push({ pathname: '/doctors/[id]', params: { id: doctor.id } }))}
            />
          </Card>
        </>
      ) : null}

      <List>
        <Row icon="person-search" iconTone="clinician" title="Find a dermatologist" subtitle={`${local} verified in ${city} and online`} chevron onPress={() => router.push('/doctors')} />
        {lastCase ? (
          <Row
            icon="folder-shared"
            iconTone="muted"
            title="Your cases"
            subtitle={`${lastCase.caseTitle}${lastCase.messages.some((m) => m.note) ? ', replied' : ''}`}
            right={noteThread ? <StatusPill label="New note" tone="clinician" /> : null}
            chevron
            onPress={() => router.push({ pathname: '/thread/[id]', params: { id: lastCase.id } })}
          />
        ) : null}
        <Row icon="history" iconTone="muted" title="Visits and notes" chevron onPress={() => router.push('/appointments')} />
      </List>
      <Disclaimer />
    </Screen>
  );
}
