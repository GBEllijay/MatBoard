import { HALF_OFF_NOTE } from '../lib/halfOff';
import { tx } from '../i18n/t.ts';


export function HalfOffCheckoutNote({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <p className="buy__half-off" role="note">
      {tx(HALF_OFF_NOTE)}
    </p>
  );
}
