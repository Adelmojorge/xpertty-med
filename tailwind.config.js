/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Montserrat Variable', 'Montserrat', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      colors: {
        navy: { 950: '#00104D', 900: '#000E7A', 800: '#001A99', 700: '#0029B8', DEFAULT: '#0033CC', 500: '#2E5BE0', 100: '#E6ECFB', 50: '#F2F5FD' },
        brand: { DEFAULT: '#0033CC' },
        go: { DEFAULT: '#00CC00', 700: '#067D06', 600: '#089408', 100: '#E3F9E3', 50: '#F1FCF1' },
        ink: { 900: '#0F172A', 700: '#334155', 500: '#64748B', 300: '#CBD5E1', 200: '#E2E8F0', 100: '#F1F5F9', 50: '#F8FAFC' },
      },
      keyframes: {
        marquee: { from: { transform: 'translateX(0)' }, to: { transform: 'translateX(-50%)' } },
        fadein: { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } },
      },
      animation: { marquee: 'marquee 40s linear infinite', 'marquee-slow': 'marquee 60s linear infinite', fadein: 'fadein .5s ease-out' },
      boxShadow: { card: '0 1px 2px rgba(15,23,42,.04), 0 1px 3px rgba(15,23,42,.06)' },
    },
  },
  plugins: [],
}
