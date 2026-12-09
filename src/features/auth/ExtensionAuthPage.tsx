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
      <div className="studio-panel-lg w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#EAE4D4] bg-[#F4F0E4] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <BrandMark size={28} />
            <span className="text-sm font-bold tracking-tight text-[#1E1B24]">
              LinguaFlow Extension
            </span>
          </div>
          <span className="rounded-full bg-[#D2F5F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#144B48]">
            Chrome Sync
          </span>
        </div>

        <div className="space-y-5 p-7">
          {syncedEmail ? (
            <div className="space-y-4">
              <Alert variant="success">
                Connected to extension as <strong>{syncedEmail}</strong>. You can
                close this window now.
              </Alert>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="w-full"
                onClick={() => window.close()}
              >
                Close window
              </Button>
            </div>
          ) : (
            <>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-[#1E1B24]">
                  Connect LinguaFlow Extension
                </h1>
                <p className="mt-1.5 text-sm text-[#575163]">
                  Sign in once with Google to link your browser extension.
                </p>
              </div>

              {error ? (
                <div className="space-y-3">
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

              <p className="border-t border-[#EAE4D4] pt-4 text-xs text-[#575163]">
                Prefer email &amp; password?{' '}
                <Link
                  to="/login"
                  className="font-semibold text-[#21615F] underline underline-offset-4 hover:text-[#144B48] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78]"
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
