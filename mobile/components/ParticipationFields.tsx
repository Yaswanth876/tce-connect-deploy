import React from 'react';
import { Text, View } from 'react-native';
import Button from './ui/Button';
import Input from './ui/Input';

export interface Participation {
  mode: 'team' | 'solo';
  min: string;
  max: string;
}

export default function ParticipationFields({ value, onChange }: {
  value: Participation; onChange: (value: Participation) => void;
}) {
  return (
    <View style={{ gap: 10 }}>
      <Text>Participation</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {(['solo', 'team'] as const).map(mode => (
          <Button key={mode} title={mode === 'solo' ? 'Solo' : 'Team'} style={{ flex: 1 }}
            variant={value.mode === mode ? 'primary' : 'outline'}
            onPress={() => onChange({ ...value, mode })} />
        ))}
      </View>
      {value.mode === 'team' && <>
        <Input label="Minimum team size" keyboardType="number-pad" value={value.min}
          onChangeText={min => onChange({ ...value, min })} />
        <Input label="Maximum team size" keyboardType="number-pad" value={value.max}
          onChangeText={max => onChange({ ...value, max })} />
      </>}
    </View>
  );
}
