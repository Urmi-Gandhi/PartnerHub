import type { UserRole } from '../../user/enums/user-role.enum.js';

export interface LoginResponse {
  accessToken: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
  };
}
