import bcrypt from 'bcrypt';

const SALT_ROUNDS = 12;

/** Hashes a password before storing it in the database. */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

/** Verifies a password against its stored hash. */
export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}
