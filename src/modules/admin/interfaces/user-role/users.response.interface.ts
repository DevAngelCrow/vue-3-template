import type { UserRoleStatus } from './user-role.status.response.interface';

export interface UsersResponse {
  id: string;
  user_name: string;
  email: string;
  is_validated: boolean;
  id_status: string;
  status?: UserRoleStatus;
  phone?: string;
}
