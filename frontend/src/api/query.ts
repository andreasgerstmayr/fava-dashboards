import { createURLSearchParamsWithFavaFilters, fetchJSON } from "./api";

export interface QueryResponse<T> {
  result: QueryResult<T>;
}

export type QueryResult<T> = T[];
export type Inventory = Record<string, number>;
export interface Position {
  units: Amount;
  cost?: Cost;
}
export interface Cost {
  number: number;
  currency: string;
  date: string;
}
export interface Amount {
  number: number;
  currency: string;
}

export interface QueryOptions {
  time?: string | null;
  account?: string | null;
  filter?: string | null;
}

export async function query<T>(bql: string, options?: QueryOptions): Promise<QueryResult<T>> {
  const params = createURLSearchParamsWithFavaFilters();
  for (const key of ["time", "account", "filter"] as const) {
    const value = options?.[key];
    if (value) {
      params.set(key, value);
    } else if (value === null || value === "") {
      params.delete(key);
    }
  }
  params.set("bql", bql);
  const url = `query?${params}`;

  const response = await fetchJSON<QueryResponse<T>>(url);
  return response.result;
}
