export interface RoutesResponse {
  id: string;
  name: string;
  description: string;
  active: boolean;
  show: boolean;
  id_parent?: string | null;
  icon: string;
  uri: string;
  order: number;
  title: string;
  parent: RoutesResponse | null;
  permissions: {
    id: string;
    name: string;
    description: string;
    active: boolean;
    category?: string;
  }[];
  required_auth: boolean;
}
