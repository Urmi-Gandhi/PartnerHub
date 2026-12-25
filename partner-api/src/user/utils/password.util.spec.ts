import { hashPassword, verifyPassword } from './password.util.js';

describe('Password utilities', () => {
  const password = 'TestPassword123!';
  vi.setConfig({ testTimeout: 20000 });
  it('should hash a password', async () => {
    const hash = await hashPassword(password);

    expect(hash).not.toBe(password);
    expect(hash).toHaveLength(60);
  });

  it('should verify a correct password', async () => {
    const hash = await hashPassword(password);

    expect(await verifyPassword(password, hash)).toBe(true);
  });

  it('should reject an incorrect password', async () => {
    const hash = await hashPassword(password);

    expect(await verifyPassword('WrongPassword', hash)).toBe(false);
  });

  it('should generate different hashes for the same password', async () => {
    const firstHash = await hashPassword(password);
    const secondHash = await hashPassword(password);

    expect(firstHash).not.toBe(secondHash);
  });
});
