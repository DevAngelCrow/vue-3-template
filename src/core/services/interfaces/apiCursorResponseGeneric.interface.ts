export interface ApiCursorResponseGeneric<T> {
  data: {
    data: T[];
    next_cursor: string | null;
  };
  message?: string;
  statusCode: number;
}
