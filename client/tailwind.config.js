/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#F4F5F1', ink: '#16231F', line: '#DCE1D8', mute: '#66756F',
        pine: { 50: '#EAF4F0', 100: '#D3E8E0', 200: '#A9D1C3', 500: '#1C8566', 600: '#0F6B55', 700: '#0B5644', 800: '#0A4638', 900: '#092F27', 950: '#06211B' },
        brass: { 50: '#FBF5E6', 100: '#F4E6BD', 400: '#CDA444', 500: '#B58B2A', 700: '#7F5F17' },
        danger: { 50: '#FDECEA', 600: '#B42318', 700: '#8F1C13' },
        warn: { 50: '#FEF3DC', 700: '#8A5A0B' },
        info: { 50: '#E8F0F8', 700: '#24527F' },
      },
      fontFamily: {
        sans: ['"Hanken Grotesk"', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['"Bricolage Grotesque"', '"Hanken Grotesk"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: { panel: '0 1px 0 rgba(22,35,31,.04), 0 6px 20px -12px rgba(22,35,31,.18)' },
    },
  },
  plugins: [],
};
