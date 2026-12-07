import { Link } from 'react-router-dom';
import { ALPHA_TESTER_FOOTER_LABEL, ALPHA_TESTER_SIGN_IN_PATH } from '../lib/alphaTesterNav';
import { tx } from '../i18n/t.ts';


/** Public footer link to the existing sign-in and code-entry page. */
export function AlphaTesterLink() {
  return <Link to={ALPHA_TESTER_SIGN_IN_PATH}>{tx(ALPHA_TESTER_FOOTER_LABEL)}</Link>;
}
