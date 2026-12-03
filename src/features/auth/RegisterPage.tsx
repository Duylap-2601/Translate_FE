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
        <div className="pixel-box w-full max-w-sm">
          <div className="flex items-center justify-between border-b-2 border-[#1E1B24] bg-[#D6D0BC] px-4 py-3">
            <div className="flex items-center gap-2">
              <div className="lg:hidden">
                <BrandMark />
              </div>
              <span className="font-pixel text-xs font-bold text-[#1E1B24]">
                NEW PROFILE
              </span>
            </div>
            <div className="flex gap-1" aria-hidden="true">
              <span className="h-2.5 w-2.5 border border-[#1E1B24] bg-[#E09F3E]" />
              <span className="h-2.5 w-2.5 border border-[#1E1B24] bg-[#2B7A78]" />
            </div>
          </div>

          <div className="space-y-5 p-6">
            <div>
              <h1 className="font-pixel text-lg font-bold text-[#1E1B24]">
                Create account
              </h1>
              <p className="mt-1 text-sm text-[#575163]">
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

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? 'Creating...' : 'Create account'}
              </Button>
            </form>

            <GoogleSignInButton
              disabled={isSubmitting}
              onSuccess={() => navigate('/dashboard', { replace: true })}
              onError={(message) => setServerError(message)}
            />

            <p className="text-sm text-[#575163]">
              Already registered?{' '}
              <Link
                to="/login"
                className="font-semibold text-[#2B7A78] underline"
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
