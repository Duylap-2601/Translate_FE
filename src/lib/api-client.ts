import axios, {
  AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios';
import type { TokenPair } from '@/types/api';
import { useAuthStore } from '@/stores/auth.store';

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/$/, '');

export const API_V1_URL = `${API_BASE_URL}/api/v1`;

interface BackendErrorBody {
  statusCode?: number;
  message?: string | string[];
  error?: string;
}

interface ApiEnvelope<T> {
  data: T;
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

export class ApiClientError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
  }
}

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_V1_URL,
  timeout: 60_000,
});

let refreshPromise: Promise<TokenPair> | null = null;

async function refreshAccessToken(refreshToken: string): Promise<TokenPair> {
  const response = await axios.post<ApiEnvelope<TokenPair>>(
    `${API_V1_URL}/auth/refresh`,
    { refreshToken },
    { timeout: 15_000 },
  );
  return response.data.data;
}

apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<BackendErrorBody>) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    const status = error.response?.status ?? 0;

    const isAuthEndpoint =
      originalRequest?.url?.includes('/auth/login') ||
      originalRequest?.url?.includes('/auth/register') ||
      originalRequest?.url?.includes('/auth/refresh');

    if (status === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint) {
      const { refreshToken, setTokens, logout } = useAuthStore.getState();

      if (refreshToken) {
        originalRequest._retry = true;
        try {
          if (!refreshPromise) {
            refreshPromise = refreshAccessToken(refreshToken).finally(() => {
              refreshPromise = null;
            });
          }
          const tokens = await refreshPromise;
          setTokens(tokens);
          originalRequest.headers.Authorization = `Bearer ${tokens.accessToken}`;
          return apiClient(originalRequest);
        } catch {
          logout();
        }
      } else {
        logout();
      }
    }

    const body = error.response?.data;
    let message = error.message || 'Request failed';
    if (body?.message) {
      message = Array.isArray(body.message) ? body.message.join(', ') : body.message;
    }

    return Promise.reject(new ApiClientError(message, status));
  },
);

export async function apiGet<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const response = await apiClient.get<ApiEnvelope<T>>(url, config);
  return response.data.data;
}

export async function apiPost<T, B = unknown>(
  url: string,
  body?: B,
  config?: AxiosRequestConfig,
): Promise<T> {
  const response = await apiClient.post<ApiEnvelope<T>>(url, body, config);
  return response.data.data;
}

export async function apiPatch<T, B = unknown>(
  url: string,
  body?: B,
  config?: AxiosRequestConfig,
): Promise<T> {
  const response = await apiClient.patch<ApiEnvelope<T>>(url, body, config);
  return response.data.data;
}

export async function apiDelete<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const response = await apiClient.delete<ApiEnvelope<T>>(url, config);
  return response.data.data;
}
