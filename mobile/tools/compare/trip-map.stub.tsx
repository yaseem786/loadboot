import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { askTrip } from '@/lib/trip-intent';
import { useState } from 'react';

import { Coach, Flash, Journey, NavRow, Stats, WarnGate, money, puIn, type Gate } from '@/screens/trips/map-parts';

export default function TripMapStub() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const leave = (k: 'docs' | 'pod' | 'emergency') => () => {
    askTrip(String(id), k);
    router.back();
  };
  const [gate, setGate] = useState<Gate | null>(null);
  const [toast, setToast] = useState<{ k: number; msg: string; bad?: boolean } | null>(null);
  return (
    <View style={{ flex: 1, padding: 40, gap: 20 }}>
      <Pressable onPress={leave('docs')}><Text>STUB-DOCS</Text></Pressable>
      <Pressable onPress={leave('pod')}><Text>STUB-POD</Text></Pressable>
      <Pressable onPress={leave('emergency')}><Text>STUB-EMERGENCY</Text></Pressable>
      {/* the sheet pieces that need no map engine, as the real screen draws them */}
      <Text>{money(2450) + puIn({ scheduled_pickup: '2026-01-01T14:05:00Z' }, Date.parse('2026-01-01T12:00:00Z'))}</Text>
      <Stats speed="62 mph" dist="48.3 mi" appt="2:30 PM" />
      <Journey at={2} />
      <Coach />
      <NavRow to={[-96.797, 32.7767]} />
      <Pressable onPress={() => setGate({ title: '⚠ Has the receiver released you?', body: 'Mark delivered ONLY after the facility has finished unloading and released you. Your dock time (detention) is measured until then — marking early can lose your detention proof. Tracking keeps running until you drive out of the receiver.', cta: '✓ Yes, unloaded & released' })}><Text>STUB-GATE</Text></Pressable>
      <Pressable onPress={() => setToast({ k: Date.now(), msg: '✓ Checked in at pickup — broker notified' })}><Text>STUB-FLASH</Text></Pressable>
      <Flash toast={toast} top={8} onDone={() => setToast(null)} />
      <WarnGate gate={gate} onYes={() => setGate(null)} onNo={() => setGate(null)} />
    </View>
  );
}
