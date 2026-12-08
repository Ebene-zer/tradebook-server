import { defineConfig } from 'vitest/config';

// Integration tests run only when INTEGRATION_DATABASE_URL points at a migrated, disposable DB.
const integrationDb = process.env.INTEGRATION_DATABASE_URL;

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'test-secret-test-secret-test-secret',
      DATABASE_URL: integrationDb ?? 'postgresql://test:test@localhost:5432/test',
    },
  },
});
