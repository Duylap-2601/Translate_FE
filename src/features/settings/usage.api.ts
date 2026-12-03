import { apiGet } from '@/lib/api-client';
import type { HealthReadyResponse, UsageSummary } from '@/types/api';

export async function getMyUsage(): Promise<UsageSummary> {
  return apiGet<UsageSummary>('/usage/me');
}

export async function getBackendReadiness(): Promise<HealthReadyResponse> {
  return apiGet<HealthReadyResponse>('/health/ready');
}
