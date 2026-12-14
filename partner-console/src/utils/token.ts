const TOKEN_KEY = 'partnerhub_access_token';

/** Retrieves the stored access token. */
export function getAccessToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}

/** Stores the access token for the current browser session. */
export function setAccessToken(token: string): void {
  sessionStorage.setItem(TOKEN_KEY, token);
}

/** Removes the access token during logout. */
export function removeAccessToken(): void {
  sessionStorage.removeItem(TOKEN_KEY);
}
