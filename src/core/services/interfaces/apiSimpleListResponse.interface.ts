export interface ApiSimpleListResponse<T> {
  data: T[];
  message: string;
  statusCode: number;
  timestamp?: string;
}
