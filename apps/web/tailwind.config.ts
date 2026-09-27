import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-noto-sans-kannada)', 'Noto Sans Kannada', 'var(--font-inter)', 'Inter', 'system-ui', 'sans-serif'],
        serif: ['var(--font-noto-serif-kannada)', 'Noto Serif Kannada', 'Georgia', 'serif'],
      },
      colors: {
        primary: {
          50: '#eef2ff',
          100: '#e0e7ff',
          200: '#c7d2fe',
          300: '#a5b4fc',
          400: '#818cf8',
          500: 'var(--color-primary-500, #1a365d)',
          600: '#15294a',
          700: '#101e38',
          800: '#0b1426',
          900: '#060a13',
          DEFAULT: 'var(--color-primary, #1a365d)',
        },
        accent: {
          50: '#fef2f2',
          100: '#fee2e2',
          500: '#e53e3e',
          600: '#dc2626',
          700: '#b91c1c',
        },
        brand: {
          red: '#a1000c',
          redHover: '#c81e1e',
          redDark: '#80000a',
          redAlert: '#dc2626',
        },
        editorial: {
          canvas: '#fbf9f8',
          card: '#f5f3f1',
          ink: '#1a1a1a',
          muted: '#5c5b59',
          hairline: '#e5e2df',
        },
        multimedia: {
          bg: '#161718',
          card: '#202123',
          border: '#2c2d30',
        },
        blueAccent: '#1e3a8a',
        wineAccent: '#94231d',
      },
    },
  },
  plugins: [],
};

export default config;
