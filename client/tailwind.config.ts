import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: '#111827',
        violet: {
          DEFAULT: '#7456F1',
          50: '#F1EEFF',
          100: '#E5DFFF',
          200: '#CABEFF',
          500: '#7456F1',
          600: '#5E3FE0',
          700: '#481DC4',
          900: '#31009A',
        },
        lavender: '#F1EEFF',
        slatebrand: '#64748B',
        canvas: '#F8FAFC',
        borderbrand: '#E2E8F0',
        successbrand: '#16A34A',
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        sans: ['"Instrument Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"Source Code Pro"', 'monospace'],
      },
      borderRadius: {
        card: '14px',
        btn: '10px',
      },
      boxShadow: {
        card: '0 1px 3px rgba(17, 24, 39, 0.04), 0 1px 2px rgba(17, 24, 39, 0.02)',
        elevated: '0 10px 30px -10px rgba(17, 24, 39, 0.12)',
      },
    },
  },
  plugins: [],
};

export default config;
