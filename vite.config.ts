import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import tmdbSearchHandler from './api/tmdb-search';

function localTmdbApiPlugin(): Plugin {
  return {
    name: 'local-tmdb-api',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '');
      if (env.TMDB_READ_ACCESS_TOKEN && !process.env.TMDB_READ_ACCESS_TOKEN) {
        process.env.TMDB_READ_ACCESS_TOKEN = env.TMDB_READ_ACCESS_TOKEN;
      }
      if (env.TMDB_API_KEY && !process.env.TMDB_API_KEY) {
        process.env.TMDB_API_KEY = env.TMDB_API_KEY;
      }
      server.middlewares.use('/api/tmdb-search', (req, res, next) => {
        if (req.method !== 'GET') {
          next();
          return;
        }
        void tmdbSearchHandler(req, res);
      });
    },
  };
}

export default defineConfig({
  base: '/',
  plugins: [react(), tailwindcss(), localTmdbApiPlugin()],
});
