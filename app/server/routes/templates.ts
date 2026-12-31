// Templates (screens 8 and 9). Owned by builder C2. Data: server/data/packs.json, templates.json and
// templates/<id>.json, all written by tools/catalog-templates.ts from the screens and the catalogue.
// ?pack= takes the pack id (insurance) or the pack name as stored (Insurance); without it, the pack plain /templates
// shows (Insurance, as screen 8 draws it); ?pack=all gives all 644. Read only: no route here changes state.
import { defineRoutes, HttpError } from '../context';
import { readSeed, readSeedIfExists } from '../data';
import type { PacksAnswer, TemplateAnswer, TemplateDetail } from '../../shared/types';

/** The pack of plain /templates (screen 8 draws Insurance chosen). */
const DEFAULT_PACK = 'insurance';

export default defineRoutes((router, { store }) => {
  router.get('/packs', (_req, res) => {
    const { _source, ...packs } = store.slot('packs', () => readSeed<PacksAnswer & { _source?: string }>('packs.json')).get();
    void _source;
    res.json(packs satisfies PacksAnswer);
  });

  router.get('/templates', (req, res) => {
    const pack = typeof req.query.pack === 'string' && req.query.pack ? req.query.pack : DEFAULT_PACK;
    const templates = [...store.templates.values()].filter((t) => pack === 'all' || t.packId === pack || t.pack === pack);
    res.json({ templates: templates.map(({ _source, ...t }) => (void _source, t)) });
  });

  router.get('/templates/:id', (req, res) => {
    const template = store.templates.get(req.params.id);
    if (!template) throw new HttpError(404, 'There is no such template.');
    const raw = /^[a-z0-9-]+$/.test(template.id) ? readSeedIfExists<TemplateDetail & { _source?: string; id?: string }>(`templates/${template.id}.json`) : undefined;
    let detail: TemplateDetail | null = null;
    if (raw) {
      const { _source, id, ...rest } = raw;
      void _source;
      void id;
      detail = rest;
    }
    // The cases its company holds now (Thornmere holds the 407 of the Insurance pack; the other companies none yet).
    const casesHeld = (store.companies.get(template.companyId)?.cases ?? []).filter((c) => c.set === template.id).length;
    res.json({ template, detail, casesHeld } satisfies TemplateAnswer);
  });
});
