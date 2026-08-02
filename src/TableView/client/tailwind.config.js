/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          bg: '#0f3d52',
          panel: '#103e53',
          panelHeader: '#123f55',
          gridHeader: '#143f55',
          border: '#1b526a',
          muted: '#8ba5b3'
        }
      },
      boxShadow: {
        panel: '0 20px 60px rgba(0,0,0,0.25)'
      }
    }
  },
  plugins: []
};