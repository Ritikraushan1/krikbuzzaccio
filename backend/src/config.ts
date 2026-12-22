import 'dotenv/config';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env var ${name}`);
  return value;
}

const jwtSecret = required('JWT_SECRET');
if (process.env.NODE_ENV === 'production' && jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters in production');
}

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: required('DATABASE_URL'),
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS ?? 12),
  // Number of reverse proxies in front of the app (nginx = 1), so req.ip is the real client IP.
  trustProxyHops: Number(process.env.TRUST_PROXY_HOPS ?? 1),
  signupRateLimitPerMinute: Number(process.env.SIGNUP_RATE_LIMIT_PER_MIN ?? 100),
  loginRateLimitPerMinute: Number(process.env.LOGIN_RATE_LIMIT_PER_MIN ?? 20),
  // Bootstrap account: created (or promoted) to super_admin on startup if both are set.
  superAdminEmail: process.env.SUPER_ADMIN_EMAIL ?? '',
  superAdminPassword: process.env.SUPER_ADMIN_PASSWORD ?? '',
  groqApiKey: process.env.GROQ_API_KEY ?? '',
  runSimulator: process.env.RUN_SIMULATOR === 'true',
};
