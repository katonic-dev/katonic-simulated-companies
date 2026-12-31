import { defineConfig, type Plugin, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

type Handler = (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => void;

/**
 * Mounts the dummy back end (server/app.ts, createApp) inside the Vite dev server,
 * so one process on one port serves the front end and /api.
 * A change to a file under <project>/server/ (code or data) rebuilds the app on the next request, which
 * resets the data to the seed; sessions live outside createApp() and stay. SICAYA_SERVER_RELOAD=0 turns the
 * rebuild off (the Playwright config sets it, so another builder's save never resets a test run).
 */
function sicayaApi(): Plugin {
  return {
    name: 'sicaya-api',
    configureServer(server: ViteDevServer) {
      let app: Promise<Handler> | null = null;
      // The back end keeps its data in .sicaya-state/<port>.json (server/persist.ts).
      process.env.SICAYA_PORT ??= String(server.config.server.port);
      const load = () =>
        (app ??= server.ssrLoadModule('/server/app.ts').then((m) => m.createApp() as Handler));
      const serverDir = path.resolve(server.config.root, 'server') + path.sep;
      const reload = process.env.SICAYA_SERVER_RELOAD !== '0';
      const drop = (file: string) => {
        if (reload && path.resolve(file).toLowerCase().startsWith(serverDir.toLowerCase())) app = null;
      };
      server.watcher.on('change', drop);
      server.watcher.on('add', drop);
      server.watcher.on('unlink', drop);
      server.middlewares.use((req, res, next) => {
        if (!req.url || !req.url.startsWith('/api')) return next();
        load()
          .then((handler) => handler(req, res, next))
          .catch((err) => {
            server.config.logger.error(String(err?.stack ?? err));
            res.statusCode = 500;
            res.setHeader('content-type', 'application/json');
            res.end(JSON.stringify({ error: 'The server could not start.' }));
          });
      });
    },
  };
}

/**
 * The port this process serves on (`--port N` or `--port=N`, else PORT, else 8860). Each port gets its own
 * dependency cache (node_modules/.vite-<port>), so one builder's server optimizing dependencies again never
 * serves "Outdated Optimize Dep" errors to another builder's running server or test run.
 */
function cliPort(): string {
  const argv = process.argv;
  const i = argv.indexOf('--port');
  const fromArg = i >= 0 ? argv[i + 1] : argv.find((a) => a.startsWith('--port='))?.slice('--port='.length);
  return /^\d+$/.test(fromArg ?? '') ? fromArg! : /^\d+$/.test(process.env.PORT ?? '') ? process.env.PORT! : '8860';
}

export default defineConfig({
  plugins: [react(), sicayaApi()],
  cacheDir: `node_modules/.vite-${cliPort()}`,
  // Every dependency is optimized when the server starts, so a first visit on a fresh cache never finds a new one
  // and reloads the page mid-test (that reload broke the first test of a run on a new port).
  optimizeDeps: {
    entries: ['index.html', 'src/**/*.tsx'],
    include: ['react', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'react-dom', 'react-dom/client', 'react-router-dom'],
  },
  // .sicaya-state holds the saved data of the back end (server/persist.ts): writing it reloads nothing.
  server: { port: 8860, strictPort: true, watch: { ignored: ['**/.sicaya-state/**'] } },
  preview: { port: 8860, strictPort: true },
  build: { outDir: 'dist', emptyOutDir: true },
});
