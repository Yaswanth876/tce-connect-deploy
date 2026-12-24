import { useState } from 'react';
import { Input } from '@/components/ui/input';

type Settings = { participationType?: 'solo' | 'team'; minTeamSize?: number; maxTeamSize?: number };

export default function ParticipationFields({ initial }: { initial?: Settings | null }) {
  const [mode, setMode] = useState(initial?.participationType || 'solo');
  const [minimum, setMinimum] = useState(String(initial?.minTeamSize ?? 2));
  return (
    <fieldset className="space-y-3 rounded-xl border p-4">
      <legend className="px-1 text-sm font-semibold">Participation</legend>
      <div className="flex gap-6">
        {(['solo', 'team'] as const).map(value => (
          <label key={value} className="flex items-center gap-2 text-sm capitalize">
            <input className="accent-primary" type="radio" name="participationType" value={value}
              checked={mode === value} onChange={() => setMode(value)} />{value}
          </label>
        ))}
      </div>
      {mode === 'team' && <div className="grid grid-cols-2 gap-3 text-sm">
        <label>Minimum team size<Input type="number" name="minTeamSize" min={2} required
          value={minimum} onChange={e => setMinimum(e.target.value)} /></label>
        <label>Maximum team size<Input type="number" name="maxTeamSize" min={Math.max(2, Number(minimum))}
          required defaultValue={initial?.maxTeamSize ?? 4} /></label>
      </div>}
    </fieldset>
  );
}
