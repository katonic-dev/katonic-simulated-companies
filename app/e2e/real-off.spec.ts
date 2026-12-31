// Real mode (server/real) is off under the normal tests: Thornmere is played from its seed files, whatever the shell
// holds. The second half checks the switch itself, without a server.
import { expect, test } from '@playwright/test';
import { isReal, modeOf } from '../server/real/mode';
import { resetData } from './helpers';

test('Thornmere stays scripted under the normal tests', async ({ request }) => {
  await resetData(request);
  const conn = await (await request.get('/api/companies/thornmere/connection')).json();
  const servicing = conn.systems.find((s: { id: string }) => s.id === 'servicing');
  expect(servicing.doors[0].mcp).toBe('http://127.0.0.1:8216/servicing/mcp');
  expect(conn.calls).toEqual({
    firstAt: '21:00',
    rows: [{ operation: 'get_claim_status_for_broker', system: 'servicing', door: 'MCP', outcome: 'Answered' }],
  });
  const again = await (await request.get('/api/companies/thornmere/connection')).json();
  expect(again.key).toBe(conn.key);

  const company = await (await request.get('/api/companies/thornmere')).json();
  expect(JSON.stringify(company)).toContain('"status":"running"');
  expect(JSON.stringify(company)).not.toContain('"real":');

  // A hold is accepted, so this server runs with SICAYA_TEST_HOLDS=1, which real mode refuses. The run is the scripted one.
  const started = await request.post('/api/runs', {
    data: { companyId: 'thornmere', caseIds: ['bq-7606'], agent: { kind: 'own' }, holdAt: 0 },
  });
  expect(started.status()).toBe(201);
  const { id } = await started.json();
  expect(await (await request.get(`/api/runs/${id}`)).text()).not.toContain('"real":');
  await resetData(request);
});

test('the switch is on only when it is asked for, and never with the test holds', () => {
  expect(modeOf({})).toEqual({ ids: [] });
  expect(modeOf({ SICAYA_REAL: '' })).toEqual({ ids: [] });
  expect(modeOf({ SICAYA_REAL: 'thornmere' })).toEqual({ ids: ['thornmere'] });
  expect(modeOf({ SICAYA_REAL: 'thornmere', SICAYA_TEST_HOLDS: '0' }).ids).toEqual(['thornmere']);
  const both = modeOf({ SICAYA_REAL: 'thornmere', SICAYA_TEST_HOLDS: '1' });
  expect(both.ids).toEqual([]);
  expect(both.refused).toContain('Real mode is refused');
  // Another company has no real program behind it.
  const other = modeOf({ SICAYA_REAL: 'tarnwell' });
  expect(other.ids).toEqual([]);
  expect(other.refused).toContain('Real mode is refused');
});

test('the gate opens for Thornmere only, not for a company started from it', () => {
  const companies = new Map([
    ['thornmere', { id: 'thornmere' }],
    ['tarnwell', { id: 'tarnwell' }],
    ['my-insurer', { id: 'my-insurer', startsFrom: 'thornmere' }],
  ]) as unknown as Parameters<typeof isReal>[0]['companies'];
  const on = modeOf({ SICAYA_REAL: 'thornmere' });
  expect(isReal({ companies }, 'thornmere', on)).toBe(true);
  expect(isReal({ companies }, 'tarnwell', on)).toBe(false);
  expect(isReal({ companies }, 'my-insurer', on)).toBe(false);
  expect(isReal({ companies: new Map() }, 'thornmere', on)).toBe(false);
  expect(isReal({ companies }, 'thornmere', modeOf({}))).toBe(false);
});
