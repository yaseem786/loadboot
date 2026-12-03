import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { askTrip } from '@/lib/trip-intent';

export default function TripMapStub() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const leave = (k: 'docs' | 'pod' | 'emergency') => () => {
    askTrip(String(id), k);
    router.back();
  };
  return (
    <View style={{ flex: 1, padding: 40, gap: 20 }}>
      <Pressable onPress={leave('docs')}><Text>STUB-DOCS</Text></Pressable>
      <Pressable onPress={leave('pod')}><Text>STUB-POD</Text></Pressable>
      <Pressable onPress={leave('emergency')}><Text>STUB-EMERGENCY</Text></Pressable>
    </View>
  );
}
