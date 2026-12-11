/** @type {import('tailwindcss').Config} */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Geist', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif'],
        display: ['Geist', 'Inter', 'sans-serif'],
      },
      colors: {
        accent: v('accent'),
        'accent-2': v('accent-2'),
        'accent-ink': v('accent-ink'),
        ink: { DEFAULT: v('ink'), 2: v('ink-2'), 3: v('ink-3'), 4: v('ink-4') },
        line: { DEFAULT: v('line'), 2: v('line-2') },
        ground: v('bg'),
        bg: v('bg'),
        surface: v('surface'),
        'surface-2': v('surface-2'),
        on: v('on'), // text that sits on ink
        warn: { bg: v('warn-bg'), ink: v('warn-ink'), dot: v('warn-dot') },
        good: { bg: v('good-bg'), ink: v('good-ink'), dot: v('good-dot') },
        bad: { bg: v('bad-bg'), ink: v('bad-ink'), dot: v('bad-dot') },
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        pop: 'var(--shadow-pop)',
        paper: 'var(--shadow-pop)',
        glow: '0 10px 30px -8px rgb(var(--accent) / .55)',
      },
      borderRadius: { xl2: '20px' },
    },
  },
  plugins: [],
}
