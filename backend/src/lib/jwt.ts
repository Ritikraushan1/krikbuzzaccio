import jwt from 'jsonwebtoken';
import { config } from '../config.js';

const ISSUER = 'krikbuzz';

export interface TokenClaims {
  sub: string; // user id
  tv: number;  // token_version at issue time
}

export function signToken(userId: number | string, tokenVersion: number): string {
  return jwt.sign({ tv: tokenVersion }, config.jwtSecret, {
    algorithm: 'HS256',
    subject: String(userId),
    issuer: ISSUER,
    expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

/** Returns the claims, or null if the token is malformed, tampered with or expired. */
export function verifyToken(token: string): TokenClaims | null {
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'], issuer: ISSUER });
    if (typeof payload === 'string' || !payload.sub || typeof payload.tv !== 'number') return null;
    return { sub: payload.sub, tv: payload.tv };
  } catch {
    return null;
  }
}
