// The People screen of a hosted copy (server/people.ts): who may sign in, kept by the owners of the copy.
//   GET  /people            everyone the copy knows by address, and what the owner can do with each
//   POST /people            { address }: invite
//   POST /people/remove     { address }: may no longer sign in; their data is kept for a set time, then deleted
//   POST /people/block      { address }: never signed in
//   POST /people/unblock    { address }
// For owners only (SICAYA_OWNERS). To everybody else, and on a laptop, none of these routes is there (404).
import type { RequestHandler } from 'express';
import { defineRoutes } from '../context';
import { plainAddress } from '../invited';
import type { RecordKind } from '../record';
import { userIdOf } from '../session';
import type { PeopleAnswer } from '../../shared/types';

export default defineRoutes((router, { hosted }) => {
  if (!hosted) return;
  const { people, config, record } = hosted;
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
  const act = (kind: RecordKind, change: (address: unknown, by: string) => string): RequestHandler => (req, res) => {
    const address = addressIn(req.body);
    // Made and written to the people file before it returns, or it throws (server/people.ts).
    const said = change(address, req.user!.email);
    // For the record of the copy, written at once like the change itself: it does not wait for the owner's own data
    // to be saved, which has nothing to do with it. The person it was done to is named by their user id.
    const plain = plainAddress(address);
    if (plain) record?.add(req.user!.id, kind, { about: userIdOf(plain) });
    res.json(answer(req.user!.email, said));
  };
  router.post('/people', owner, act('invited', people.invite));
  router.post('/people/remove', owner, act('removed', people.remove));
  router.post('/people/block', owner, act('blocked', people.block));
  router.post('/people/unblock', owner, act('unblocked', people.unblock));
});
