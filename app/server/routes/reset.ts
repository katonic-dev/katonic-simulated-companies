// Back to the starting data, for the visitor who asks: every other visitor keeps their own data (server/stores.ts).
// Used by the tests. Sessions stay.
// In real mode the running program of a real company goes back to its starting data too; it keeps running, and a real run on it is stopped.
import { defineRoutes } from '../context';
import { resetRealCompany } from '../real/executor';
import { isReal, MODE } from '../real/mode';

export default defineRoutes((router, { store, hosted }) => {
  router.post('/reset', async (_req, res) => {
    for (const id of MODE.ids) {
      if (isReal(store, id)) await resetRealCompany(id);
    }
    store.reset();
    hosted?.record?.note(res, 'started-again');
    res.status(204).end();
  });
});
