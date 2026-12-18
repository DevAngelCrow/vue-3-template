export interface CursorPaginationMeta {
  next_cursor: string | null;
  limit: number;
  has_next_page: boolean;
}

export interface ApiCursorResponseGeneric<T> {
  data: T[];
  meta: CursorPaginationMeta;
  message?: string;
  statusCode: number;
  timestamp?: string;
}
