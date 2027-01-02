// The Activity screen of a hosted copy (server/activity.ts): what each person did here, for the owners.
//   GET /activity              the people with their figures, the runs of the last days, the most used companies and
//                              agents, and the past from the record of the copy (server/record.ts)
//   GET /activity/record.csv   every line of that record, as a file for a spreadsheet
// For owners only (SICAYA_OWNERS). To everybody else, and on a laptop, the routes are not there (404).
import { defineRoutes } from '../context';
import { csvRow, RECORD_COLUMNS } from '../record';
import { userIdOf } from '../session';

export default defineRoutes((router, { hosted }) => {
  if (!hosted) return;
  router.get('/activity', (req, res) => {
    if (!req.user || !hosted.people.isOwnerUser(req.user)) return void res.status(404).json({ error: 'Not found.' });
    res.json(hosted.activity.answer(req.user.email));
  });

  router.get('/activity/record.csv', async (req, res) => {
    const { record } = hosted;
    if (!record || !req.user || !hosted.people.isOwnerUser(req.user)) return void res.status(404).json({ error: 'Not found.' });
    // A person the copy knows by address is named by it, as on the screen. Anyone else stays a user id: a person who
    // is not invited, and one whose data was deleted for good.
    const names = new Map(hosted.people.list(req.user.email).map((row) => [userIdOf(row.address), row.address]));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="sicaya-activity-${new Date().toISOString().slice(0, 10)}.csv"`);
    // Sent a part at a time, each when the one before has left: a long record is never held whole in memory.
    const sent = (): Promise<void> =>
      new Promise((resolve) => {
        const done = () => {
          res.off('drain', done);
          res.off('close', done);
          resolve();
        };
        res.once('drain', done);
        res.once('close', done);
      });
    let out = `${RECORD_COLUMNS.join(',')}\r\n`;
    for (const line of record.lines()) {
      out += csvRow(line, names);
      if (out.length > 64_000) {
        if (!res.write(out)) await sent();
        out = '';
        // The reader went away: nothing more to send.
        if (res.destroyed) return;
      }
    }
    res.end(out);
  });
});
