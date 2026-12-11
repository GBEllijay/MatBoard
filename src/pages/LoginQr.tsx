import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { HomeMark } from '../components/HomeMark';
import { useAlphaHomePath } from '../hooks/useAlphaHomePath';
import { previewLoginQr, signInWithQr } from '../lib/emailLogin';
import { loginQrSignInLabel, loginQrTokenOk } from '../lib/loginQr';

/**
 * Phone opened /q/<token> from the owner's sign-in QR.
 * The page names the seat first. The button is what uses the token.
 */
export function LoginQrPage() {
  const params = useParams();
  const token = typeof params.token === 'string' ? params.token : '';
  const navigate = useNavigate();
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (!loginQrTokenOk(token)) {
      setChecking(false);
      setError('That sign-in QR is not valid.');
      return;
    }
    let alive = true;
    void previewLoginQr(token).then((result) => {
      if (!alive) return;
      setChecking(false);
      if (result.ok) setName(result.name);
      else setError(result.error);
    });
    return () => {
      alive = false;
    };
  }, [token]);

  const signIn = () => {
    if (!name || pending) return;
    setPending(true);
    setError(null);
    void signInWithQr(token).then((result) => {
      setPending(false);
      if (!result.ok) {
        setName(null);
        setError(result.error);
        return;
      }
      navigate('/products', { replace: true });
    });
  };

  const homeTo = useAlphaHomePath();

  return (
    <main className="home">
      <div className="home__inner">
        <HomeMark to={homeTo} />
        <article className="buy account login-qr">
          <header className="buy__card">
            <h2>Sign in</h2>
            {checking ? <p role="status">Checking this QR…</p> : null}
            {name ? <p>This phone will sign in as this instructor. It works once.</p> : null}
            {error ? (
              <p className="buy__status" role="alert">
                {error}
              </p>
            ) : null}
            {name ? (
              <button type="button" className="btn btn--white login-qr__go" onClick={signIn} disabled={pending}>
                {pending ? 'Signing in…' : loginQrSignInLabel(name)}
              </button>
            ) : null}
          </header>
        </article>
      </div>
    </main>
  );
}
