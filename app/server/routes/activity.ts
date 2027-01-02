// The Activity screen of a hosted copy (server/activity.ts): what each person did here, for the owners.
//   GET /activity   the people with their figures, the runs of the last days, the most used companies and agents
// For owners only (SICAYA_OWNERS). To everybody else, and on a laptop, the route is not there (404).
import { defineRoutes } from '../context';

export default defineRoutes((router, { hosted }) => {
  if (!hosted) return;
  router.get('/activity', (req, res) => {
    if (!req.user || !hosted.people.isOwnerUser(req.user)) return void res.status(404).json({ error: 'Not found.' });
    res.json(hosted.activity.answer(req.user.email));
  });
});
