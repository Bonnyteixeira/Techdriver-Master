export type ApiResponse<T> = {
  data: T;
  message: string;
  success: boolean;
};

export type PaginatedData<T> = {
  items: T[];
  total: number;
  page: number;
  perPage: number;
  hasMore: boolean;
};

export type PaginatedResponse<T> = ApiResponse<PaginatedData<T>>;

export type ApiError = {
  message: string;
  code: string;
  statusCode: number;
  errors?: Record<string, string[]>;
};
