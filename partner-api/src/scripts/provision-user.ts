import dataSource from '../config/data-source.js';
import { User } from '../user/entities/user.entity.js';
import { UserRole } from '../user/enums/user-role.enum.js';
import { hashPassword } from '../user/utils/password.util.js';

/** Creates an internal user with a hashed password. */
async function provisionUser(): Promise<void> {
  const [name, rawEmail, role] = process.argv.slice(2);
  const password = process.env.PROVISION_USER_PASSWORD;

  if (!name?.trim() || !rawEmail?.trim() || !role || !password) {
    throw new Error('Name, email, role and password are required.');
  }

  if (role !== UserRole.OPS && role !== UserRole.FINANCE) {
    throw new Error('Role must be OPS or FINANCE.');
  }

  if (password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error(
      'Password must contain at least 12 characters and at most 72 bytes.',
    );
  }

  const email = rawEmail.trim().toLowerCase();

  await dataSource.initialize();

  try {
    const userRepository = dataSource.getRepository(User);

    const existingUser = await userRepository.findOne({
      where: { email },
    });

    if (existingUser) {
      throw new Error('User already exists.');
    }

    const passwordHash = await hashPassword(password);

    const user = userRepository.create({
      name: name.trim(),
      email,
      passwordHash,
      role,
      isActive: true,
    });

    await userRepository.save(user);

    console.log('User created successfully.');
    console.log('Email:', user.email);
    console.log('Role:', user.role);
  } finally {
    await dataSource.destroy();
  }
}

provisionUser().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
