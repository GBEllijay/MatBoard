import { Link } from 'react-router-dom';
import { useAlphaTesterAccess } from '../hooks/useAlphaTesterAccess';
import { ALPHA_TESTER_FOOTER_LABEL, alphaTesterFooterPath } from '../lib/alphaTesterNav';
import { tx } from '../i18n/t.ts';

/**
 * Footer "Alpha test login".
 * Same door as the update button: useAlphaTesterAccess. A public visitor
 * and a Scoreboard (White) purchase do not see it.
 * With alpha access (open door or live seat) it returns to /products.
 * Not signed in, the path stays /account.
 */
export function AlphaTesterLink() {
  const alpha = useAlphaTesterAccess();
  if (!alpha) return null;
  return <Link to={alphaTesterFooterPath(alpha)}>{tx(ALPHA_TESTER_FOOTER_LABEL)}</Link>;
}
