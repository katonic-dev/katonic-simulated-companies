// The People screen of a hosted copy (server/people.ts): who may sign in, kept by the owners of the copy.
//   GET  /people            everyone the copy knows by address, and what the owner can do with each
//   POST /people            { address }: invite
//   POST /people/remove     { address }: may no longer sign in; their data is kept for a set time, then deleted
//   POST /people/block      { address }: never signed in
//   POST /people/unblock    { address }
// For owners only (SICAYA_OWNERS). To everybody else, and on a laptop, none of these routes is there (404).
import type { RequestHandler } from 'express';
import { defineRoutes } from '../context';
import type { PeopleAnswer } from '../../shared/types';

export default defineRoutes((router, { hosted }) => {
  if (!hosted) return;
  const { people, config } = hosted;
  const owner: RequestHandler = (req, res, next) => {
    if (req.user && people.isOwnerUser(req.user)) return next();
    res.status(404).json({ error: 'Not found.' });
  };
  const answer = (me: string, said?: string): PeopleAnswer => ({
    people: people.list(me),
    keepDays: people.keepDays,
    ways: config.ways.map((w) => w.label),
    ...(said ? { said } : {}),
  });
  const addressIn = (body: unknown): unknown => (body && typeof body === 'object' ? (body as { address?: unknown }).address : undefined);

  router.get('/people', owner, (req, res) => void res.json(answer(req.user!.email)));
  router.post('/people', owner, (req, res) => void res.json(answer(req.user!.email, people.invite(addressIn(req.body), req.user!.email))));
  router.post('/people/remove', owner, (req, res) => void res.json(answer(req.user!.email, people.remove(addressIn(req.body), req.user!.email))));
  router.post('/people/block', owner, (req, res) => void res.json(answer(req.user!.email, people.block(addressIn(req.body), req.user!.email))));
  router.post('/people/unblock', owner, (req, res) => void res.json(answer(req.user!.email, people.unblock(addressIn(req.body), req.user!.email))));
});
