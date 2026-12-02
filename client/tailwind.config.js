/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      // Семантичні кольори: значення задаються CSS-змінними у styles/index.css
      // окремо для світлої і темної теми.
      colors: {
        bg: token('bg'),
        surface: {
          DEFAULT: token('surface'),
          2: token('surface-2'),
          3: token('surface-3'),
        },
        line: {
          DEFAULT: token('line'),
          strong: token('line-strong'),
        },
        grid: token('grid'),
        ink: token('ink'),
        muted: token('muted'),
        subtle: token('subtle'),
        primary: {
          DEFAULT: token('primary'),
          hover: token('primary-hover'),
          soft: token('primary-soft'),
          line: token('primary-line'),
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        sm: '0 1px 2px 0 rgb(var(--shadow) / 0.06)',
        DEFAULT: '0 1px 3px 0 rgb(var(--shadow) / 0.08), 0 1px 2px -1px rgb(var(--shadow) / 0.08)',
        md: '0 4px 12px -2px rgb(var(--shadow) / 0.10)',
        lg: '0 12px 32px -8px rgb(var(--shadow) / 0.18)',
        xl: '0 24px 48px -12px rgb(var(--shadow) / 0.25)',
      },
    },
  },
  plugins: [],
};
