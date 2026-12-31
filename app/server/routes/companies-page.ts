// The Companies page (screens 7 and 15). Owned by builder C1.
//   GET /companies-page   { industries }  the Industry options of screen 7, in order (server/data/industries.json,
//                         written by tools/seed-named-pages.ts from the screen).
import { defineRoutes } from '../context';
import { readSeed } from '../data';
import type { CompaniesPageAnswer } from '../../shared/types';

export default defineRoutes((router) => {
  router.get('/companies-page', (_req, res) => {
    const { industries } = readSeed<CompaniesPageAnswer>('industries.json');
    const answer: CompaniesPageAnswer = { industries };
    res.json(answer);
  });
});
