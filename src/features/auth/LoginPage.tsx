import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BrandMark } from '@/components/layout/AppShell';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { extractErrorMessage } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth.store';
import { AuthShowcase } from './AuthShowcase';
import { GoogleSignInButton } from './GoogleSignIn';
import { fetchCurrentUser, loginUser } from './auth.api';
import { loginSchema, type LoginFormValues } from './auth.schemas';

export function LoginPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const setTokens = useAuthStore((state) => state.setTokens);
  const setUser = useAuthStore((state) => state.setUser);
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ||
    '/dashboard';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const tokens = await loginUser(values);
      setTokens(tokens);
      const profile = await fetchCurrentUser();
      setUser(profile);
      navigate(redirectTo, { replace: true });
    } catch (error) {
      setServerError(extractErrorMessage(error, 'Unable to sign in.'));
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <AuthShowcase />

      <div className="flex items-center justify-center px-6 py-12">
        <div className="studio-panel-lg w-full max-w-md p-8">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <BrandMark />
            <span className="text-base font-bold tracking-tight text-[#1E1B24]">
              LinguaFlow
            </span>
          </div>

          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[#1E1B24]">
                Sign in
              </h1>
              <p className="mt-1.5 text-sm text-[#575163]">
                Enter your email and password to open your workspace.
              </p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {serverError ? <Alert variant="danger">{serverError}</Alert> : null}

              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  {...register('email')}
                />
                {errors.email ? (
                  <p className="text-xs font-medium text-[#C94242]">
                    {errors.email.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  {...register('password')}
                />
                {errors.password ? (
                  <p className="text-xs font-medium text-[#C94242]">
                    {errors.password.message}
                  </p>
                ) : null}
              </div>

              <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? 'Signing in...' : 'Sign in'}
              </Button>
            </form>

            <GoogleSignInButton
              disabled={isSubmitting}
              onSuccess={() => navigate(redirectTo, { replace: true })}
              onError={(message) => setServerError(message)}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EAE4D4] pt-4 text-sm text-[#575163]">
              <p>
                New here?{' '}
                <Link
                  to="/register"
                  className="font-semibold text-[#21615F] underline underline-offset-4 hover:text-[#144B48] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78]"
                >
                  Create account
                </Link>
              </p>
              <Link
                to="/welcome"
                className="font-medium text-[#21615F] underline underline-offset-4 hover:text-[#144B48] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78]"
              >
                Explore LinguaFlow
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
