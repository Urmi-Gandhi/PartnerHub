import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { AuthContext } from './auth.context';
import type { User, LoginRequest } from '../types/auth.types';
import { login as loginApi, getCurrentUser } from '../services/auth.service';
import { getAccessToken, setAccessToken, removeAccessToken } from '../utils/token';
import { useQueryClient } from '@tanstack/react-query';

interface AuthProviderProps {
  children: ReactNode;
}

export default function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const queryClient = useQueryClient();
  /** Restores the authenticated session after page refresh. */
  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      const token = getAccessToken();

      try {
        if (!token) {
          return;
        }

        const currentUser = await getCurrentUser();

        if (!cancelled) {
          setUser({
            id: currentUser.sub,
            name: currentUser.email,
            email: currentUser.email,
            role: currentUser.role,
          });
        }
      } catch {
        if (!cancelled) {
          removeAccessToken();
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void restoreSession();

    return () => {
      cancelled = true;
    };
  }, []);

  /** Authenticates the user and stores the access token. */
  async function login(input: LoginRequest): Promise<void> {
    const response = await loginApi(input);

    setAccessToken(response.accessToken);
    setUser(response.user);
  }

  /** Clears the authenticated session. */
  function logout(): void {
    removeAccessToken();
    queryClient.clear();
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: user !== null,
        isLoading,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
