import type { Config } from 'tailwindcss'

const config: Config = {
  darkMode: ['class'],
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        background: '#0A0A0F',
        card: '#12121A',
        'card-glass': 'rgba(18,18,26,0.85)',
        primary: {
          DEFAULT: '#00D4FF',
          50: 'rgba(0,212,255,0.05)',
          100: 'rgba(0,212,255,0.10)',
          200: 'rgba(0,212,255,0.20)',
          500: '#00D4FF',
          600: '#00B8DB',
        },
        volt: {
          green: '#39FF14',
          yellow: '#FFD700',
          red: '#FF3B30',
        },
        charger: {
          available: '#00C896',
          occupied: '#FF6B35',
          offline: '#555570',
          maintenance: '#FFD700',
        },
        muted: '#8888AA',
        border: 'rgba(255,255,255,0.08)',
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Noto Sans', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      backgroundImage: {
        'gradient-dark': 'linear-gradient(135deg, #0A0A0F 0%, #12121A 100%)',
        'gradient-blue': 'linear-gradient(135deg, #00D4FF20 0%, transparent 100%)',
        'gradient-volt': 'linear-gradient(135deg, #39FF1420 0%, transparent 100%)',
        'gradient-card': 'linear-gradient(145deg, rgba(255,255,255,0.05) 0%, transparent 100%)',
      },
      boxShadow: {
        'glow-blue': '0 0 20px rgba(0,212,255,0.3)',
        'glow-green': '0 0 20px rgba(57,255,20,0.3)',
        'glow-red': '0 0 20px rgba(255,59,48,0.3)',
        'glass': '0 8px 32px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.08)',
        'card': '0 4px 24px rgba(0,0,0,0.3)',
      },
      borderRadius: {
        '2xl': '16px',
        '3xl': '24px',
        '4xl': '32px',
      },
      animation: {
        'pulse-ring': 'pulse-ring 2s cubic-bezier(0.455,0.03,0.515,0.955) infinite',
        'lightning': 'lightning 0.8s ease-in-out infinite alternate',
        'slide-up': 'slide-up 0.3s cubic-bezier(0.32,0.72,0,1)',
        'fade-in': 'fade-in 0.2s ease-out',
        'typewriter': 'typewriter 0.05s steps(1)',
        'spin-slow': 'spin 3s linear infinite',
      },
      keyframes: {
        'pulse-ring': {
          '0%': { transform: 'scale(1)', opacity: '0.8' },
          '100%': { transform: 'scale(2)', opacity: '0' },
        },
        'lightning': {
          '0%': { filter: 'brightness(1) drop-shadow(0 0 4px #39FF14)' },
          '100%': { filter: 'brightness(1.5) drop-shadow(0 0 12px #39FF14)' },
        },
        'slide-up': {
          '0%': { transform: 'translateY(100%)' },
          '100%': { transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
      },
      backdropBlur: {
        xs: '2px',
      },
    },
  },
  plugins: [require('@tailwindcss/typography')],
}

export default config
