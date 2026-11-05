export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export class PaginatedResult<T> {
  constructor(
    readonly data: T[],
    readonly meta: PageMeta,
  ) {}
}

export function paginate<T>(
  data: T[],
  total: number,
  page: number,
  limit: number,
): PaginatedResult<T> {
  return new PaginatedResult(data, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
}
