import type { GlobalStatusResponse } from '@/modules/catalogs/interfaces/global-status/global-status.response.interface';

export interface MaritalStatus {
  id?: string;
  name: string;
  description: string;
  status?: GlobalStatusResponse;
}
