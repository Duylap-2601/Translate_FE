import { ExtensionAuthSync } from '@/features/auth/ExtensionAuthSync';
import { AppProviders } from './providers/AppProviders';
import { AppRouter } from './router';

export function App() {
  return (
    <AppProviders>
      <ExtensionAuthSync />
      <AppRouter />
    </AppProviders>
  );
}
