import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import tmdbSearchHandler from './api/tmdb-search';
import geocodeHandler, { lookupAddress } from './api/geocode';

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
        'NOMINATIM_CONTACT_EMAIL',
        'GEOCODE_COUNTRY_CODES',
      ]) {
        if (env[key] && !process.env[key]) process.env[key] = env[key];
      }
      server.middlewares.use('/api/tmdb-search', (req, res) => {
        void tmdbSearchHandler(req, res);
      });
      // Mirrors isLocalDemoMode in src/lib/supabase.ts: demo mode has no Supabase login,
      // so the dev server looks addresses up directly. Production always requires a member session.
      const supabaseConfigured = Boolean(
        env.VITE_SUPABASE_URL?.trim() &&
          (env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || env.VITE_SUPABASE_ANON_KEY?.trim())
      );
      const localDemo = env.VITE_DATA_SOURCE?.trim() === 'local' || !supabaseConfigured;
      server.middlewares.use('/api/geocode', (req, res) => {
        if (!localDemo) {
          void geocodeHandler(req, res);
          return;
        }
        const url = new URL(req.url ?? '/', 'http://localhost');
        void lookupAddress(url.searchParams.get('q') ?? '').then((result) => {
          res.statusCode = result.status;
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify(result.body));
        });
      });
    },
  };
}

export default defineConfig({
  base: '/',
  plugins: [react(), tailwindcss(), localTmdbApiPlugin()],
});
