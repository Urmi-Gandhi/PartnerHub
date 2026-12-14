import { apiRequest } from './api.service';
import type { LoginRequest, LoginResponse, CurrentUserResponse } from '../types/auth.types';

/** Authenticates an internal user. */
export function login(input: LoginRequest): Promise<LoginResponse> {
  return apiRequest<LoginResponse>(
    '/auth/login',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    false,
  );
}

/** Retrieves the currently authenticated user's identity. */
export function getCurrentUser(): Promise<CurrentUserResponse> {
  return apiRequest<CurrentUserResponse>('/auth/me');
}
