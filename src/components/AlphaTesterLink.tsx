import { useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import {
  ALPHA_TESTER_CODE_PATH,
  ALPHA_TESTER_FOOTER_LABEL,
  alphaTesterHrefNow,
  subscribeAlphaTesterHref,
} from '../lib/alphaTesterNav';

/** Footer testers link. Destination depends on a saved edition or a signed-in account. */
export function AlphaTesterLink() {
  const to = useSyncExternalStore(subscribeAlphaTesterHref, alphaTesterHrefNow, () => ALPHA_TESTER_CODE_PATH);
  return <Link to={to}>{ALPHA_TESTER_FOOTER_LABEL}</Link>;
}
