import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { BrandMark } from '@/components/layout/AppShell';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { extractErrorMessage } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth.store';
import { AuthShowcase } from './AuthShowcase';
import { GoogleSignInButton } from './GoogleSignIn';
import { fetchCurrentUser, registerUser } from './auth.api';
import { registerSchema, type RegisterFormValues } from './auth.schemas';

export function RegisterPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const setTokens = useAuthStore((state) => state.setTokens);
  const setUser = useAuthStore((state) => state.setUser);
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '' },
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const tokens = await registerUser(values);
      setTokens(tokens);
      const profile = await fetchCurrentUser();
      setUser(profile);
      navigate('/dashboard', { replace: true });
    } catch (error) {
      setServerError(extractErrorMessage(error, 'Unable to register account.'));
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
                Create account
              </h1>
              <p className="mt-1.5 text-sm text-[#575163]">
                Set up your profile for video subtitles and live meetings.
              </p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {serverError ? <Alert variant="danger">{serverError}</Alert> : null}

              <div className="space-y-1.5">
                <Label htmlFor="fullName">Full name</Label>
                <Input
                  id="fullName"
                  type="text"
                  autoComplete="name"
                  placeholder="Nguyen Van A"
                  {...register('fullName')}
                />
                {errors.fullName ? (
                  <p className="text-xs font-medium text-[#C94242]">
                    {errors.fullName.message}
                  </p>
                ) : null}
              </div>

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
                  autoComplete="new-password"
                  placeholder="Minimum 8 characters"
                  {...register('password')}
                />
                {errors.password ? (
                  <p className="text-xs font-medium text-[#C94242]">
                    {errors.password.message}
                  </p>
                ) : null}
              </div>

              <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? 'Creating...' : 'Create account'}
              </Button>
            </form>

            <GoogleSignInButton
              disabled={isSubmitting}
              onSuccess={() => navigate('/dashboard', { replace: true })}
              onError={(message) => setServerError(message)}
            />

            <p className="border-t border-[#EAE4D4] pt-4 text-sm text-[#575163]">
              Already registered?{' '}
              <Link
                to="/login"
                className="font-semibold text-[#21615F] underline underline-offset-4 hover:text-[#144B48] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78]"
              >
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
