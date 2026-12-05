/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#101114',
        panel: '#181A20',
        card: '#202229',
        ink: '#F5F5F7',
        muted: '#92949F',
        violet: { DEFAULT: '#A78BFA', 600: '#8b6cf0' },
        cyan: { DEFAULT: '#79D6FF' },
      },
      fontFamily: {
        display: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      screens: { xs: '360px' },
      boxShadow: {
        glow: '0 0 0 1px rgba(167,139,250,.5), 0 8px 30px rgba(167,139,250,.18)',
      },
    },
  },
  plugins: [],
};
