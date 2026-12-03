export interface UserRoleByIdRoleItem {
  id: string;
  name: string;
  description: string;
  id_status: string;
  code: string;
}

export interface UserRoleByIdResponse {
  id: string;
  user_name: string;
  email: string;
  is_validated: boolean;
  id_status: string;
  role: UserRoleByIdRoleItem[];
}
