const COMMON_WEAK = ['password', '123456', 'qwerty', 'admin123', 'welcome', 'pass@123'];

export interface PasswordStrength {
  score: number; // 0 to 5
  valid: boolean;
  checks: {
    length: boolean;
    upper: boolean;
    lower: boolean;
    digit: boolean;
    symbol: boolean;
    notCommon: boolean;
  };
  label: 'Very Weak' | 'Weak' | 'Fair' | 'Strong' | 'Very Strong';
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  const checks = {
    length: password.length >= 12,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    digit: /\d/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
    notCommon: !COMMON_WEAK.some((w) => password.toLowerCase().includes(w)),
  };
  const passed = [checks.length, checks.upper, checks.lower, checks.digit, checks.symbol].filter(
    Boolean,
  ).length;
  const valid = passed === 5 && checks.notCommon && password.length <= 128;
  const score = checks.notCommon ? passed : Math.min(2, passed);
  const label =
    score <= 1
      ? 'Very Weak'
      : score === 2
        ? 'Weak'
        : score === 3
          ? 'Fair'
          : score === 4
            ? 'Strong'
            : 'Very Strong';
  return { score, valid, checks, label };
}
