import type { Config } from 'tailwindcss';

// Tokens espelham prototype/styles.css (variáveis CSS definidas em globals.css).
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)', surface: 'var(--surface)', ink: 'var(--ink)', ink2: 'var(--ink2)', mute: 'var(--mute)',
        line: 'var(--line)', accent: 'var(--accent)', night: 'var(--night)', sun: 'var(--sun)', sand: 'var(--sand)',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        serif: ['"Iowan Old Style"', '"Palatino Linotype"', 'ui-serif', 'Georgia', 'serif'],
      },
      borderRadius: { card: '24px' },
    },
  },
  plugins: [],
};
export default config;
