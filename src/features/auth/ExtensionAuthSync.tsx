import { useEffect, useRef } from 'react';
import { API_BASE_URL, ApiClientError } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth.store';
import { createExtensionTokenFromSession, fetchCurrentUser } from './auth.api';

let inflightSync: Promise<boolean> | null = null;

function broadcastSync(token: string, email: string) {
  window.postMessage(
    {
      source: 'linguaflow-web',
      type: 'LF_WEB_AUTH_SYNC',
      token,
      email,
      apiUrl: API_BASE_URL,
    },
    window.location.origin,
  );
}

/**
 * Exchange the current web session for a long-lived extension token and
 * broadcast it to the LinguaFlow browser extension content script on this origin.
 * Falls back to the active access token if the backend has not deployed the
 * `/auth/extension-token/session` endpoint yet.
 */
export async function syncSessionToExtension(email: string): Promise<boolean> {
  if (inflightSync) {
    return inflightSync;
  }

  inflightSync = createExtensionTokenFromSession()
    .then(({ token }) => {
      broadcastSync(token, email);
      return true;
    })
    .catch(async (err) => {
      if (err instanceof ApiClientError && err.statusCode === 404) {
        // Backend does not have `/auth/extension-token/session` yet; ensure the
        // cached access token is fresh (triggers refresh flow if expired).
        try {
          const profile = await fetchCurrentUser();
          const freshToken = useAuthStore.getState().accessToken;
          if (freshToken) {
            broadcastSync(freshToken, profile.email || email);
            return true;
          }
        } catch {
          return false;
        }
      }
      return false;
    })
    .finally(() => {
      inflightSync = null;
    });

  return inflightSync;
}

export function ExtensionAuthSync() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const email = useAuthStore((state) => state.user?.email ?? null);
  const wasSignedInRef = useRef(false);

  useEffect(() => {
    if (accessToken && email) {
      wasSignedInRef.current = true;
      void syncSessionToExtension(email);
      return;
    }

    if (!accessToken && wasSignedInRef.current) {
      wasSignedInRef.current = false;
      window.postMessage(
        {
          source: 'linguaflow-web',
          type: 'LF_WEB_AUTH_CLEAR',
        },
        window.location.origin,
      );
    }
  }, [accessToken, email]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (
        event.source !== window ||
        event.origin !== window.location.origin ||
        event.data?.source !== 'linguaflow-extension' ||
        event.data?.type !== 'LF_EXTENSION_REQUEST_SYNC'
      ) {
        return;
      }

      const state = useAuthStore.getState();
      if (state.accessToken && state.user?.email) {
        void syncSessionToExtension(state.user.email);
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  return null;
}
