import { api } from './api';
import type { HealthResponse } from '../types/api';

export async function fetchHealthStatus(): Promise<HealthResponse> {
  const { data } = await api.get<HealthResponse>('/health');
  return data;
}
