import type { ApiErrorResponse } from '../types/loan.types';
import { getAccessToken } from '../utils/token';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

export class ApiError extends Error {
  public readonly details: ApiErrorResponse;

  constructor(details: ApiErrorResponse) {
    super(Array.isArray(details.message) ? details.message.join(', ') : details.message);

    this.details = details;
    this.name = 'ApiError';
  }
}

/** Sends an API request with the access token when required. */
export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
  authenticated = true,
): Promise<T> {
  const headers = new Headers(options.headers);

  if (options.body instanceof FormData) {
    headers.delete('Content-Type');
  } else if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (authenticated) {
    const token = getAccessToken();

    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const error: ApiErrorResponse = await response.json();
    throw new ApiError(error);
  }

  return response.json() as Promise<T>;
}
