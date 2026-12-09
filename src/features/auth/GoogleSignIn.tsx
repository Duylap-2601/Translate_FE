import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google';
import { useEffect, useState } from 'react';
import { cn, extractErrorMessage } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth.store';
import { fetchAuthConfig, fetchCurrentUser, loginWithGoogle } from './auth.api';

function GoogleVectorMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.18 7.18 0 0 1 4.9 12c0-.8.14-1.57.38-2.29V6.62H1.28a12 12 0 0 0 0 10.76l4-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.09C6.23 6.88 8.88 4.77 12 4.77Z"
      />
    </svg>
  );
}

/**
 * Wraps the app in GoogleOAuthProvider only when a client id is configured on
 * the backend. If Google Sign-In is not set up, children render unchanged.
 */
export function GoogleAuthBoundary({ children }: { children: React.ReactNode }) {
  const [clientId, setClientId] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    fetchAuthConfig()
      .then((config) => {
        if (!cancelled) setClientId(config.googleClientId);
      })
      .catch(() => {
        if (!cancelled) setClientId(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!clientId) {
    return <>{children}</>;
  }

  return <GoogleOAuthProvider clientId={clientId}>{children}</GoogleOAuthProvider>;
}

export function GoogleSignInButton({
  onSuccess,
  onError,
  disabled,
  showDivider = true,
}: {
  onSuccess: () => void;
  onError: (message: string) => void;
  disabled?: boolean;
  showDivider?: boolean;
}) {
  const setTokens = useAuthStore((state) => state.setTokens);
  const setUser = useAuthStore((state) => state.setUser);
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchAuthConfig()
      .then((config) => {
        if (!cancelled) setAvailable(Boolean(config.googleClientId));
      })
      .catch(() => {
        if (!cancelled) setAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!available) {
    return null;
  }

  return (
    <div className="space-y-4">
      {showDivider ? (
        <div className="flex items-center gap-3">
          <span className="h-px flex-1 bg-[#DFD8C5]" />
          <span className="text-xs font-medium text-[#575163]">or</span>
          <span className="h-px flex-1 bg-[#DFD8C5]" />
        </div>
      ) : null}

      <div
        className={cn(
          'studio-btn relative h-11 w-full overflow-hidden rounded-xl border border-[#918A78] bg-[#FAF7ED] text-[#1E1B24] shadow-[0_2px_6px_-2px_rgba(30,27,36,0.08),inset_0_1px_0_rgba(255,255,255,0.8)] hover:border-[#6F6858] hover:bg-[#F2EDE0] focus-within:ring-2 focus-within:ring-[#2B7A78] focus-within:ring-offset-2 focus-within:ring-offset-[#FAF7ED]',
          disabled && 'pointer-events-none opacity-60',
        )}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none flex h-full w-full items-center justify-center gap-2.5 px-4"
        >
          <GoogleVectorMark />
          <span className="text-sm font-semibold text-[#1E1B24]">
            Continue with Google
          </span>
        </div>

        <div className="absolute inset-0 flex items-center justify-center opacity-[0.001]">
          <GoogleLogin
            onSuccess={async (credentialResponse) => {
              if (!credentialResponse.credential) {
                onError('Google did not return a credential.');
                return;
              }
              try {
                const result = await loginWithGoogle(credentialResponse.credential);
                setTokens(result);
                const profile = await fetchCurrentUser();
                setUser(profile);
                onSuccess();
              } catch (error) {
                onError(extractErrorMessage(error, 'Google sign-in failed.'));
              }
            }}
            onError={() => onError('Google sign-in was cancelled or failed.')}
            theme="outline"
            size="large"
            width="400"
            text="continue_with"
          />
        </div>
      </div>
    </div>
  );
}
