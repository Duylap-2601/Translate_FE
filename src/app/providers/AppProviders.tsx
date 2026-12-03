import type { ReactNode } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { GoogleAuthBoundary } from '@/features/auth/GoogleSignIn';

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <GoogleAuthBoundary>
      <BrowserRouter>{children}</BrowserRouter>
    </GoogleAuthBoundary>
  );
}
