import path from 'path';

const here = (p) => path.join(import.meta.dirname, p).replace(/\\/g, '/');

/** @type {import('tailwindcss').Config} */
export default {
  content: [here('index.html'), here('src/**/*.{ts,tsx}')],
  theme: {
    extend: {
      colors: {
        void: '#04050B',
        base: '#070915',
        surface: '#0B0E1C',
        panel: '#0F1326',
        raised: '#151A31',
        line: '#1D2342',
        ink: { DEFAULT: '#E8ECFF', muted: '#8C94BA', dim: '#4D5478' },
        cyan: { DEFAULT: '#22E4FF', soft: '#7DF1FF', deep: '#0EA5C4' },
        violet: { DEFAULT: '#8B5CFF', soft: '#B49BFF' },
        orange: { DEFAULT: '#FF7A1A', soft: '#FFB347' },
        mint: '#2EF2A0',
        rose: '#FF3D7F',
        amber: '#FFC24B',
      },
      fontFamily: {
        display: ['Orbitron', 'sans-serif'],
        sans: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(34,228,255,.35), 0 0 30px -6px rgba(34,228,255,.45)',
        'glow-violet': '0 0 0 1px rgba(139,92,255,.4), 0 0 30px -6px rgba(139,92,255,.5)',
        'glow-orange': '0 0 0 1px rgba(255,122,26,.45), 0 0 30px -6px rgba(255,122,26,.5)',
        panel: '0 30px 60px -30px rgba(0,0,0,.8), inset 0 1px 0 rgba(255,255,255,.04)',
      },
      keyframes: {
        rise: { from: { opacity: '0', transform: 'translateY(10px)' }, to: { opacity: '1', transform: 'none' } },
        pulseDot: { '0%,100%': { opacity: '1', transform: 'scale(1)' }, '50%': { opacity: '.4', transform: 'scale(.8)' } },
        sweep: { from: { transform: 'translateX(-100%)' }, to: { transform: 'translateX(200%)' } },
        spinSlow: { to: { transform: 'rotate(360deg)' } },
        scan: { from: { backgroundPosition: '0 0' }, to: { backgroundPosition: '0 100%' } },
      },
      animation: {
        rise: 'rise .45s cubic-bezier(.2,.8,.2,1) both',
        'pulse-dot': 'pulseDot 1.8s ease-in-out infinite',
        sweep: 'sweep 2.4s ease-in-out infinite',
        'spin-slow': 'spinSlow 18s linear infinite',
      },
    },
  },
  plugins: [],
};
