import path from 'path';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

// Absolute config path, so the dashboard also works when Vite runs from another folder.
export default {
  plugins: [tailwindcss({ config: path.resolve(import.meta.dirname, 'tailwind.config.js') }), autoprefixer()],
};
