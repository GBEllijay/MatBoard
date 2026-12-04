import { Link } from 'react-router-dom';
import {
  ALPHA_TESTER_EMAIL_REQUEST_LABEL,
  ALPHA_TESTER_INVITE_LEAD,
  ALPHA_TESTER_SIGN_IN_PATH,
  alphaTesterRequestMailto,
} from '../lib/alphaTesterNav';

/** Invitation, Sign in, and Email a request on the existing Pro alpha-code page. */
export function AlphaTesterInvite() {
  return (
    <div className="alpha-tester-invite" data-testid="alpha-tester-invite">
      <p>
        Already have a code? Enter it above, or <Link to={ALPHA_TESTER_SIGN_IN_PATH}>Sign in</Link>.
      </p>
      <p>{ALPHA_TESTER_INVITE_LEAD}</p>
      <a className="btn btn--white" href={alphaTesterRequestMailto()}>
        {ALPHA_TESTER_EMAIL_REQUEST_LABEL}
      </a>
    </div>
  );
}
