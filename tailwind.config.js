/** @type {import('tailwindcss').Config} */
module.exports = {
  future: {
    hoverOnlyWhenSupported: true,
  },
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-geist)', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        montserrat: ['var(--font-geist)', 'system-ui', 'sans-serif'],
        reading: ['var(--font-literata)', 'Georgia', 'Cambria', 'Times New Roman', 'serif'],
      },
      fontSize: {
        reading: ['1.125rem', { lineHeight: '1.6' }],
        title: ['1.5rem', { lineHeight: '1.25', letterSpacing: '-0.02em' }],
        heading: ['1.125rem', { lineHeight: '1.35', letterSpacing: '-0.01em' }],
        meta: ['0.8125rem', { lineHeight: '1.4' }],
      },
      colors: {
        'day-bg': 'var(--day-bg)',
        'day-accent': 'var(--day-accent)',
        'night-bg': 'var(--night-bg)',
        'night-accent': 'var(--night-accent)',
        'prompt': 'var(--prompt)',
        'app-bg': 'var(--app-bg)',
        'app-text': 'var(--app-text)',
        'app-form-bg': 'var(--app-form-bg)',
        'app-input-bg': 'var(--app-input-bg)',
        'app-input-border': 'var(--app-input-border)',
        'app-divider': 'var(--app-divider)',
        'app-primary': 'var(--app-primary)',
        'app-secondary': 'var(--app-secondary)',
        canvas: 'rgb(var(--canvas-rgb) / <alpha-value>)',
        ink: 'rgb(var(--ink-rgb) / <alpha-value>)',
        'ink-hover': 'rgb(var(--ink-hover-rgb) / <alpha-value>)',
        field: 'rgb(var(--field-rgb) / <alpha-value>)',
      },
      boxShadow: {
        sheet: 'var(--shadow-sheet)',
      },
      animation: {
        'fade-in': 'fadeIn 160ms ease-out',
        'fade-in-out': 'fadeInOut 3s ease-in-out',
        'rise-in': 'riseIn 160ms ease-out both',
        'pulse': 'pulse 1.5s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        fadeInOut: {
          '0%': { opacity: '0' },
          '10%': { opacity: '1' },
          '90%': { opacity: '1' },
          '100%': { opacity: '0' },
        },
        riseIn: {
          '0%': { opacity: '0', transform: 'translateY(4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        pulse: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.5' },
        },
      },
    },
  },
  plugins: [],
} 