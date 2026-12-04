/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        command: {
          darkest: '#090d16',
          bg: '#0b1120',
          card: '#131b2e',
          cardHover: '#18233c',
          border: '#1f2d4a',
          borderLight: '#2a3b61',
          text: '#f1f5f9',
          muted: '#94a3b8',
        },
        emergency: {
          red: '#ef4444',
          redGlow: 'rgba(239, 68, 68, 0.25)',
          amber: '#f59e0b',
          amberGlow: 'rgba(245, 158, 11, 0.25)',
          green: '#10b981',
          greenGlow: 'rgba(16, 185, 129, 0.25)',
          blue: '#3b82f6',
          blueGlow: 'rgba(59, 130, 246, 0.25)',
          purple: '#8b5cf6',
        }
      },
      animation: {
        'pulse-fast': 'pulse 1.2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'radar': 'radar 2s linear infinite',
      },
      keyframes: {
        radar: {
          '0%': { transform: 'scale(0.8)', opacity: '0.8' },
          '100%': { transform: 'scale(2.2)', opacity: '0' },
        }
      }
    },
  },
  plugins: [],
}
