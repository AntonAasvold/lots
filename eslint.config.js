import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      'apps/web/vite.config.ts',
      'scripts/**/*.mjs',
      'apps/web/scripts/**/*.mjs',
      'playwright.config.ts',
      'e2e/**',
      'playwright-report/**',
      'test-results/**',
      // Vendored Web Awesome for the Keycloak login theme (not app source).
      'dev/keycloak/themes/**/resources/webawesome/**',
      'dev/keycloak/themes/**/resources/js/wa-boot.js',
    ],
  },
  {
    files: ['**/*.ts'],
    ignores: ['apps/web/src/main.ts', 'apps/web/src/tk-app.ts'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['apps/web/src/main.ts', 'apps/web/src/tk-app.ts'],
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ['apps/web/src/*.ts'],
          defaultProject: 'apps/web/tsconfig.json',
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
);
