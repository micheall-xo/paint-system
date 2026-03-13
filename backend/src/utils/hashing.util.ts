import bcrypt from 'bcrypt';
import crypto from 'crypto';

const SALT_ROUNDS = parseInt(process.env.BCRYPT_SALT_ROUNDS || '12');

export const hashPassword = async (password: string): Promise<string> => {
  return bcrypt.hash(password, SALT_ROUNDS);
};

export const comparePassword = async (
  password: string,
  hash: string
): Promise<boolean> => {
  return bcrypt.compare(password, hash);
};

export const generateHash = (data: string): string => {
  return crypto.createHash('sha256').update(data).digest('hex');
};

export const generateTokenHash = (token: string): string => {
  return generateHash(token);
};
