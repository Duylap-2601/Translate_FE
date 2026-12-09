import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Copy, KeyRound, Server } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { PageHeader } from '@/components/shared/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import {
  createExtensionToken,
  fetchCurrentUser,
  updateProfile,
} from '@/features/auth/auth.api';
import { profileSchema, type ProfileFormValues } from '@/features/auth/auth.schemas';
import { extractErrorMessage, formatCurrencyUsd, formatDateTime } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth.store';
import type {
  ExtensionTokenResult,
  HealthReadyResponse,
  UsageSummary,
} from '@/types/api';
import { getBackendReadiness, getMyUsage } from './usage.api';

export function SettingsPage() {
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [health, setHealth] = useState<HealthReadyResponse | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [extPassword, setExtPassword] = useState('');
  const [extBusy, setExtBusy] = useState(false);
  const [extError, setExtError] = useState<string | null>(null);
  const [extResult, setExtResult] = useState<ExtensionTokenResult | null>(null);
  const [extCopied, setExtCopied] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: user?.fullName ?? '' },
  });

  useEffect(() => {
    if (user) {
      reset({ fullName: user.fullName });
    }
  }, [user, reset]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoadingMeta(true);
      try {
        const [profileRes, usageRes, healthRes] = await Promise.all([
          fetchCurrentUser(),
          getMyUsage(),
          getBackendReadiness().catch(() => null),
        ]);
        if (!cancelled) {
          setUser(profileRes);
          setUsage(usageRes);
          setHealth(healthRes);
        }
      } finally {
        if (!cancelled) setLoadingMeta(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [setUser]);

  const onSubmit = async (values: ProfileFormValues) => {
    setSaveMessage(null);
    setSaveError(null);
    try {
      const updated = await updateProfile(values.fullName);
      setUser(updated);
      setSaveMessage('Changes saved.');
    } catch (error) {
      setSaveError(extractErrorMessage(error, 'Failed to save profile changes.'));
    }
  };

  const handleGenerateExtensionToken = async () => {
    if (!user?.email) return;
    if (extPassword.length < 8) {
      setExtError('Enter your account password (minimum 8 characters).');
      return;
    }
    setExtError(null);
    setExtBusy(true);
    try {
      const result = await createExtensionToken({
        email: user.email,
        password: extPassword,
      });
      setExtResult(result);
      setExtPassword('');
    } catch (error) {
      setExtError(
        extractErrorMessage(
          error,
          'Could not issue extension token. Verify your password.',
        ),
      );
    } finally {
      setExtBusy(false);
    }
  };

  const handleCopyExtToken = async () => {
    if (!extResult) return;
    await navigator.clipboard.writeText(extResult.token);
    setExtCopied(true);
    window.setTimeout(() => setExtCopied(false), 1500);
  };

  return (
    <div className="space-y-7">
      <PageHeader
        title="Settings"
        description="Manage your account details, browser extension access, AI usage, and server health."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Profile</CardTitle>
              <CardDescription>
                Update the name displayed in your workspace.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                {saveMessage ? <Alert variant="success">{saveMessage}</Alert> : null}
                {saveError ? <Alert variant="danger">{saveError}</Alert> : null}

                <div className="space-y-1.5">
                  <Label htmlFor="settings-email">Email</Label>
                  <Input id="settings-email" value={user?.email ?? ''} disabled />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="settings-fullName">Full name</Label>
                  <Input id="settings-fullName" {...register('fullName')} />
                  {errors.fullName ? (
                    <p className="text-xs font-medium text-[#C94242]">
                      {errors.fullName.message}
                    </p>
                  ) : null}
                </div>

                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Saving...' : 'Save changes'}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#2B7A78]" />
                Browser Extension Token
              </CardTitle>
              <CardDescription>
                Issue a long-lived token for the Chrome tab-capture extension (for
                accounts with a password).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {extError ? <Alert variant="danger">{extError}</Alert> : null}

              <div className="space-y-1.5">
                <Label htmlFor="ext-password">Confirm password</Label>
                <Input
                  id="ext-password"
                  type="password"
                  value={extPassword}
                  onChange={(e) => setExtPassword(e.target.value)}
                  placeholder="Enter your password"
                  disabled={extBusy}
                />
              </div>

              <Button
                type="button"
                variant="outline"
                disabled={extBusy || !user?.email}
                onClick={() => void handleGenerateExtensionToken()}
              >
                {extBusy ? 'Issuing...' : 'Generate extension token'}
              </Button>

              {extResult ? (
                <div className="space-y-2.5 rounded-xl border border-[#DFD8C5] bg-[#F4F0E4] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#1E1B24]">
                      Token (expires in {extResult.expiresIn})
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleCopyExtToken()}
                    >
                      {extCopied ? (
                        <Check className="h-3.5 w-3.5 text-[#3B8754]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {extCopied ? 'Copied' : 'Copy'}
                    </Button>
                  </div>
                  <p className="font-mono-time break-all text-xs text-[#3E394A]">
                    {extResult.token}
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>AI Usage</CardTitle>
              <CardDescription>
                Estimated spend recorded across transcription, translation, TTS, and
                summaries.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loadingMeta ? (
                <Spinner label="Loading usage..." />
              ) : usage ? (
                <div className="space-y-4">
                  <div className="flex items-baseline justify-between rounded-xl bg-[#D2F5F2]/55 px-4 py-3.5">
                    <span className="text-xs font-semibold text-[#144B48]">
                      Estimated total
                    </span>
                    <span className="font-mono-time text-2xl font-bold text-[#1E1B24]">
                      {formatCurrencyUsd(usage.totalCostUsd)}
                    </span>
                  </div>
                  <dl className="divide-y divide-[#EAE4D4]">
                    {Object.entries(usage.byKind).length === 0 ? (
                      <p className="text-sm text-[#575163]">No usage recorded yet.</p>
                    ) : (
                      Object.entries(usage.byKind).map(([kind, count]) => (
                        <div
                          key={kind}
                          className="flex items-center justify-between py-2.5 text-sm"
                        >
                          <dt className="text-xs font-medium text-[#575163]">{kind}</dt>
                          <dd className="font-mono-time font-semibold text-[#1E1B24]">
                            {count}
                          </dd>
                        </div>
                      ))
                    )}
                  </dl>
                </div>
              ) : (
                <p className="text-sm text-[#575163]">Usage metrics unavailable.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Server className="h-4 w-4 text-[#2B7A78]" />
                Server Status
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loadingMeta ? (
                <Spinner label="Checking backend..." />
              ) : health ? (
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2">
                    <Badge variant={health.status === 'ok' ? 'success' : 'warning'}>
                      API: {health.status}
                    </Badge>
                    <Badge
                      variant={health.checks.database === 'up' ? 'success' : 'danger'}
                    >
                      DB: {health.checks.database}
                    </Badge>
                  </div>
                  <span className="text-xs text-[#575163]">
                    Checked {formatDateTime(health.timestamp)}
                  </span>
                </div>
              ) : (
                <Alert variant="warning">
                  Backend readiness check failed. Verify the NestJS API is running.
                </Alert>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
