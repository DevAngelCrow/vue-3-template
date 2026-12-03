import type { RoutesResponse } from './routes.response.interface';

export interface RouteResponseById {
  id: string;
  name: string;
  description: string;
  active: boolean;
  show: boolean;
  required_auth: boolean;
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
  }[];
}
