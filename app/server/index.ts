// Production: `npm run build` then `npm start`. One Node process serves dist/ and /api.
import path from 'node:path';
import express from 'express';
import { createApp } from './app';

const port = Number(process.env.PORT ?? 8860);
const dist = path.resolve(process.cwd(), 'dist');
let app: ReturnType<typeof createApp>;
try {
  app = createApp();
} catch (err) {
  // A hosted copy that is not set up right (server/hosted.ts) says what is missing and does not start.
  console.error(err instanceof Error && err.message.startsWith('The hosted copy') ? err.message : err);
  process.exit(1);
}
app.use(express.static(dist, { index: false }));
app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
  res.sendFile(path.join(dist, 'index.html'));
});
const server = app.listen(port, () => console.log(`Sicaya on http://localhost:${port}`));
if (app.ctx.hosted) {
  // A hosted copy does not wait for ever on the other side. A request has to be here whole within 30 seconds (its
  // first lines within 15), and a connection on which nothing moves for a minute is closed: one that sends half a
  // request, or asks and never reads the answer, then stops holding memory. No request of a hosted copy takes the
  // app anywhere near that long. (The app's own limits are in server/limits.ts; how many connections there are at
  // all is for what stands in front of the app, the ingress.)
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  server.setTimeout(60_000);
}
