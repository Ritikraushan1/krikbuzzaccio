import bcrypt from 'bcryptjs';
import { config } from '../config.js';

export const hashPassword = (plain: string) => bcrypt.hash(plain, config.bcryptRounds);
export const verifyPassword = (plain: string, hash: string) => bcrypt.compare(plain, hash);

// Compared against when the email doesn't exist, so a failed login takes the same time
// whether or not the account exists (no user enumeration by timing).
export const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', config.bcryptRounds);
