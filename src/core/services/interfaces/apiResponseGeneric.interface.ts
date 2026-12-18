import type { Pagination } from './pagination.interface';

export interface ApiResponseGeneric<T> {
  data: T[];
  meta: Pagination;
  message: string;
  statusCode: number;
  timestamp?: string;
}
