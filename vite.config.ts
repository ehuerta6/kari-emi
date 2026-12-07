import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import tmdbSearchHandler from './api/tmdb-search';

function localTmdbApiPlugin(): Plugin {
  return {
    name: 'local-tmdb-api',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '');
      for (const key of [
        'TMDB_READ_ACCESS_TOKEN',
        'TMDB_API_KEY',
        'VITE_SUPABASE_URL',
        'VITE_SUPABASE_PUBLISHABLE_KEY',
        'VITE_SUPABASE_ANON_KEY',
      ]) {
        if (env[key] && !process.env[key]) process.env[key] = env[key];
      }
      server.middlewares.use('/api/tmdb-search', (req, res) => {
        void tmdbSearchHandler(req, res);
      });
    },
  };
}

export default defineConfig({
  base: '/',
  plugins: [react(), tailwindcss(), localTmdbApiPlugin()],
});
