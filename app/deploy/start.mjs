// Starts the built app in a container: `node deploy/start.mjs` from the project folder, after `npm run build`.
// In a container the app is process 1, and process 1 gets no default answer to "stop". Without these two lines
// Kubernetes (or `docker stop`) would wait its whole grace time and then kill the process. The saved data is written
// whole after every change (a temp file, then a rename; server/persist.ts), so ending at once loses nothing saved.
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => process.exit(0));
await import('../dist-server/index.js');
