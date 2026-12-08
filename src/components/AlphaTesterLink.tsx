import { Link } from 'react-router-dom';
import { useAlphaTesterAccess } from '../hooks/useAlphaTesterAccess';
import { ALPHA_TESTER_FOOTER_LABEL, ALPHA_TESTER_SIGN_IN_PATH } from '../lib/alphaTesterNav';
import { tx } from '../i18n/t.ts';

/**
 * Footer link to the existing sign-in page.
 * Same door as the update button: useAlphaTesterAccess. A public visitor
 * and a Scoreboard (White) purchase do not see it.
 */
export function AlphaTesterLink() {
  const alpha = useAlphaTesterAccess();
  if (!alpha) return null;
  return <Link to={ALPHA_TESTER_SIGN_IN_PATH}>{tx(ALPHA_TESTER_FOOTER_LABEL)}</Link>;
}
