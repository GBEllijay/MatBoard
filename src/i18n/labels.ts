import { t } from './t.ts';

/** Belt chips. The stored rank stays the English word; this is the label only. */
const BELT_KEYS: Record<string, string> = {
  White: 'roster:beltWhite',
  Blue: 'roster:beltBlue',
  Purple: 'roster:beltPurple',
  Brown: 'roster:beltBrown',
  Black: 'roster:beltBlack',
  Grey: 'roster:beltGrey',
  Yellow: 'roster:beltYellow',
  Orange: 'roster:beltOrange',
  Green: 'roster:beltGreen',
};

export function beltLabel(stored: string): string {
  const key = BELT_KEYS[stored];
  return key ? t(key) : stored;
}
