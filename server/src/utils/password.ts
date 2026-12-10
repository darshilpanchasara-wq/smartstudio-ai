import crypto from 'crypto';

const COMMON_WEAK_SUBSTRINGS = [
  'password',
  '123456',
  '12345678',
  'qwerty',
  'admin123',
  'welcome',
  'letmein',
  'pass@123',
];

export const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,128}$/;

export function validateStrongPassword(password: string): { valid: boolean; reason?: string } {
  if (typeof password !== 'string' || password.length < 12) {
    return { valid: false, reason: 'Password must be at least 12 characters long' };
  }
  if (password.length > 128) {
    return { valid: false, reason: 'Password must not exceed 128 characters' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, reason: 'Password must include at least one uppercase letter' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, reason: 'Password must include at least one lowercase letter' };
  }
  if (!/\d/.test(password)) {
    return { valid: false, reason: 'Password must include at least one number' };
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return { valid: false, reason: 'Password must include at least one special symbol (!@#$%^&*)' };
  }
  const lower = password.toLowerCase();
  if (COMMON_WEAK_SUBSTRINGS.some((s) => lower.includes(s))) {
    return { valid: false, reason: 'Password contains a commonly compromised sequence' };
  }
  return { valid: true };
}

export function generateStrongRandomPassword(length = 18): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*-_=+?';
  const all = upper + lower + digits + symbols;
  const pick = (chars: string) => chars[crypto.randomInt(chars.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) {
    chars.push(pick(all));
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
