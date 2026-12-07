import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/dist-test/**',
      'partner-console/**',
      'partner-api/**',
    ],
  },
  {
    files: ['**/*.js', '**/*.ts'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
  },
);
