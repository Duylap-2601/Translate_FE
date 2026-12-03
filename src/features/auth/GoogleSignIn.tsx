import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google';
import { useEffect, useState } from 'react';
import { cn, extractErrorMessage } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth.store';
import { fetchAuthConfig, fetchCurrentUser, loginWithGoogle } from './auth.api';

function PixelGoogleMark() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Top red arc */}
      <rect x="5" y="1" width="6" height="2" fill="#EA4335" />
      <rect x="3" y="2" width="2" height="2" fill="#EA4335" />
      <rect x="11" y="2" width="2" height="2" fill="#EA4335" />
      {/* Left yellow arc */}
      <rect x="1" y="4" width="2" height="8" fill="#FBBC05" />
      <rect x="2" y="3" width="2" height="2" fill="#FBBC05" />
      <rect x="2" y="11" width="2" height="2" fill="#FBBC05" />
      {/* Bottom green arc */}
      <rect x="5" y="13" width="6" height="2" fill="#34A853" />
      <rect x="3" y="12" width="2" height="2" fill="#34A853" />
      <rect x="11" y="11" width="2" height="2" fill="#34A853" />
      {/* Right blue bar + stem */}
      <rect x="13" y="7" width="2" height="5" fill="#4285F4" />
      <rect x="8" y="7" width="6" height="2" fill="#4285F4" />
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
          <span className="h-0.5 flex-1 bg-[#1E1B24]/30" />
          <span className="font-pixel text-[10px] text-[#575163]">OR</span>
          <span className="h-0.5 flex-1 bg-[#1E1B24]/30" />
        </div>
      ) : null}

      <div
        className={cn(
          'pixel-btn relative h-10 w-full overflow-hidden bg-[#FAF7ED] text-[#1E1B24] hover:bg-[#EFECE1] focus-within:ring-2 focus-within:ring-[#2B7A78] focus-within:ring-offset-2 focus-within:ring-offset-[#FAF7ED]',
          disabled && 'pointer-events-none opacity-60',
        )}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none flex h-full w-full items-center justify-center gap-2.5 px-3.5"
        >
          <PixelGoogleMark />
          <span className="font-pixel text-xs font-normal text-[#1E1B24]">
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
