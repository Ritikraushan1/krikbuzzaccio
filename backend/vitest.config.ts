import { defineConfig } from 'vitest/config';

const testEnv = {
  NODE_ENV: 'test',
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://krikbuzz:krikbuzz@localhost:5432/krikbuzz_test',
  JWT_SECRET: 'test-secret-test-secret-test-secret-123',
  BCRYPT_ROUNDS: '4',
  TRUST_PROXY_HOPS: '0',
  LOGIN_RATE_LIMIT_PER_MIN: '5',
  SUPER_ADMIN_EMAIL: 'root@test.local',
  SUPER_ADMIN_PASSWORD: 'root-password-123',
};
Object.assign(process.env, testEnv); // for globalSetup, which runs outside the test workers

export default defineConfig({
  test: {
    env: testEnv,
    globalSetup: './test/global-setup.ts',
    fileParallelism: false, // files share one database
  },
});
