import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '../../user/enums/user-role.enum.js';

export const ROLES_KEY = 'roles';

/** Defines the roles allowed to access an endpoint. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
