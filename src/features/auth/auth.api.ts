import { apiGet, apiPatch, apiPost } from '@/lib/api-client';
import type { ExtensionTokenResult, TokenPair, UserProfile } from '@/types/api';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  email: string;
  password: string;
  fullName: string;
}

export interface GoogleLoginResult extends TokenPair {
  isNewUser: boolean;
}

export async function loginUser(payload: LoginPayload): Promise<TokenPair> {
  return apiPost<TokenPair, LoginPayload>('/auth/login', payload);
}

export async function registerUser(payload: RegisterPayload): Promise<TokenPair> {
  return apiPost<TokenPair, RegisterPayload>('/auth/register', payload);
}

export async function loginWithGoogle(credential: string): Promise<GoogleLoginResult> {
  return apiPost<GoogleLoginResult, { credential: string }>('/auth/google', {
    credential,
  });
}

export async function fetchAuthConfig(): Promise<{ googleClientId: string | null }> {
  return apiGet<{ googleClientId: string | null }>('/auth/config');
}

export async function createExtensionToken(
  payload: LoginPayload,
): Promise<ExtensionTokenResult> {
  return apiPost<ExtensionTokenResult, LoginPayload>('/auth/extension-token', payload);
}

export async function createExtensionTokenFromSession(): Promise<ExtensionTokenResult> {
  return apiPost<ExtensionTokenResult>('/auth/extension-token/session');
}

export async function fetchCurrentUser(): Promise<UserProfile> {
  return apiGet<UserProfile>('/users/me');
}

export async function updateProfile(fullName: string): Promise<UserProfile> {
  return apiPatch<UserProfile, { fullName: string }>('/users/me', { fullName });
}
