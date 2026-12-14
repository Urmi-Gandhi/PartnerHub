import { useContext } from 'react';
import { AuthContext } from '../context/auth.context';

/** Provides access to the shared authentication state. */
export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }

  return context;
}
