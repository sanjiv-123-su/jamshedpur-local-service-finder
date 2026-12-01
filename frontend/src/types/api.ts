export interface DatabaseHealth {
  state: string;
  host: string | null;
  name: string | null;
  supportsTransactions: boolean;
}

export interface HealthResponse {
  status: string;
  timestamp: string;
  uptime: number;
  environment: string;
  database: DatabaseHealth;
}
