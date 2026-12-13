import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ACCOUNT_PATH, LOGIN_EVENT, readLoginHint } from '../lib/emailLogin';
import { t } from '../i18n/t.ts';
import { isPublicHostGateInBrowser } from '../lib/siteHosts';

/** "Sign in" until this browser has an email sign-in, then "Account". Both open /account. */
export function AccountLink({ className = 'home__text-btn' }: { className?: string }) {
  const [hint, setHint] = useState(() => readLoginHint());
  useEffect(() => {
    const update = () => setHint(readLoginHint());
    window.addEventListener(LOGIN_EVENT, update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener(LOGIN_EVENT, update);
      window.removeEventListener('storage', update);
    };
  }, []);
  // Web buyers have no account. With PUBLIC_HOST_GATE on, sign-in lives on the alpha host only.
  if (isPublicHostGateInBrowser()) return null;
  return (
    <Link className={className} to={ACCOUNT_PATH} title={hint ? t('common:signedInAs', { hint }) : t('common:signInWithEmail')}>
      {hint ? t('common:account') : t('common:signIn')}
    </Link>
  );
}
