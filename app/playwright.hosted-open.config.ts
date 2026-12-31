// The hosted tests on the copy where GitHub is open to anyone (SICAYA_GITHUB_OPEN=1): playwright.hosted.config.ts with
// HOSTED_E2E_GITHUB_OPEN=1, so that one command runs them on any computer (npm run test:hosted:open). The tests of
// e2e-hosted/open.spec.ts run only here; on the usual run they are skipped.
//
//   npm run test:hosted:open                          the dev app (Vite)
//   HOSTED_E2E_BUILT=1 npm run test:hosted:open       the built app (run `npm run build` first)
//
// Never run it at the same time as `npm run test:hosted`: the two use the same ports.
process.env.HOSTED_E2E_GITHUB_OPEN = '1';
// Loaded only now: the settings of the tests read the line above when they are first loaded.
const { default: config } = await import('./playwright.hosted.config');
export default config;
