import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '@/components/layout/AppShell';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/stores/auth.store';
import { fetchAuthConfig } from './auth.api';
import { syncSessionToExtension } from './ExtensionAuthSync';
import { GoogleSignInButton } from './GoogleSignIn';

export function ExtensionAuthPage() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const userEmail = useAuthStore((state) => state.user?.email ?? null);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncedEmail, setSyncedEmail] = useState<string | null>(null);
  const [googleAvailable, setGoogleAvailable] = useState<boolean | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchAuthConfig()
      .then((cfg) => {
        if (!cancelled) setGoogleAvailable(Boolean(cfg.googleClientId));
      })
      .catch(() => {
        if (!cancelled) setGoogleAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!accessToken || !userEmail) return;
    let cancelled = false;
    setSyncing(true);
    setError(null);
    void syncSessionToExtension(userEmail).then((ok) => {
      if (cancelled) return;
      setSyncing(false);
      if (ok) {
        setSyncedEmail(userEmail);
        window.setTimeout(() => {
          window.close();
        }, 700);
      } else {
        setError('Could not sync session to the extension. Try again once the backend finishes deploying.');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [accessToken, userEmail, retryTick]);

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-8">
      <div className="pixel-box w-full max-w-sm">
        <div className="flex items-center justify-between border-b-2 border-[#1E1B24] bg-[#D6D0BC] px-4 py-3">
          <div className="flex items-center gap-2">
            <BrandMark />
            <span className="font-pixel text-xs font-bold text-[#1E1B24]">
              EXTENSION SIGN IN
            </span>
          </div>
          <div className="flex gap-1" aria-hidden="true">
            <span className="h-2.5 w-2.5 border border-[#1E1B24] bg-[#E09F3E]" />
            <span className="h-2.5 w-2.5 border border-[#1E1B24] bg-[#2B7A78]" />
          </div>
        </div>

        <div className="space-y-4 p-6">
          {syncedEmail ? (
            <div className="space-y-3">
              <Alert variant="success">
                Connected to extension as <strong>{syncedEmail}</strong>. You can
                close this window now.
              </Alert>
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                onClick={() => window.close()}
              >
                Close window
              </Button>
            </div>
          ) : (
            <>
              <div>
                <h1 className="font-pixel text-base font-bold text-[#1E1B24]">
                  Connect LinguaFlow Extension
                </h1>
                <p className="mt-1 text-sm text-[#575163]">
                  Sign in once with Google to link your browser extension.
                </p>
              </div>

              {error ? (
                <div className="space-y-2">
                  <Alert variant="danger">{error}</Alert>
                  {accessToken && userEmail ? (
                    <Button
                      type="button"
                      className="w-full"
                      disabled={syncing}
                      onClick={() => setRetryTick((n) => n + 1)}
                    >
                      {syncing ? 'Syncing...' : `Retry sync as ${userEmail}`}
                    </Button>
                  ) : null}
                </div>
              ) : null}

              {googleAvailable === null ? (
                <p className="text-xs text-[#575163]">
                  Checking Google Sign-In availability...
                </p>
              ) : googleAvailable === false ? (
                <Alert variant="danger">
                  Google Sign-In is not configured on the backend yet. Please
                  sign in with email and password instead.
                </Alert>
              ) : null}

              <GoogleSignInButton
                showDivider={false}
                onSuccess={() => {
                  setError(null);
                }}
                onError={(message) => setError(message)}
              />

              <p className="text-xs text-[#575163]">
                Prefer email &amp; password?{' '}
                <Link
                  to="/login"
                  className="font-semibold text-[#2B7A78] underline"
                >
                  Open regular sign in
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
