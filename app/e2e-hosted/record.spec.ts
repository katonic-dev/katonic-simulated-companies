// The record of a hosted copy (server/record.ts): one line for each thing that happens, for the Activity screen of
// the owners (server/activity.ts, src/pages/people/ActivityPage.tsx). First the record on its own, with files and a
// clock of its own; then through the app, which keeps its lines in memory in this run (SICAYA_PERSIST=0).
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type APIRequestContext, type Browser } from '@playwright/test';
import { atGitHub, atGoogle, atMicrosoft, noteOf, resetInvited, signIn, signInApi, standIn, whoAmI, writeBlocked } from './helpers';
import { baseURL, githubOpen, LIMITS, PEOPLE } from './settings';
import { createActivity } from '../server/activity';
import { NOBODY_BLOCKED } from '../server/blocked';
import { hostedOf } from '../server/hosted';
import type { Limits } from '../server/limits';
import { createPeople } from '../server/people';
import { companyFields, createRecord, csvRow, LINES_A_DAY, RECORD_COLUMNS, RECORD_WEEKS, type RecordLine } from '../server/record';
import { userIdOf } from '../server/session';
import type { ActivityAnswer } from '../shared/types';

const { asha, cara, mallory, olga } = PEOPLE;
const DAY = 24 * 60 * 60 * 1000;

test.beforeEach(async () => {
  await standIn.clear();
  resetInvited();
  writeBlocked([]);
});

test('the settings say how long the record is kept', () => {
  const GOOD = {
    SICAYA_HOSTED: '1',
    SICAYA_PUBLIC_URL: 'https://app.example.com',
    SICAYA_SESSION_SECRET: 'a-secret-of-this-test-only-0123456789abcdef',
    SICAYA_INVITED_FILE: '/etc/sicaya/invited.txt',
    SICAYA_GITHUB_CLIENT_ID: 'id',
    SICAYA_GITHUB_CLIENT_SECRET: 'secret',
  };
  expect(hostedOf(GOOD)?.recordKeepMonths).toBe(13);
  expect(hostedOf({ ...GOOD, SICAYA_RECORD_KEEP_MONTHS: ' 6 ' })?.recordKeepMonths).toBe(6);
  for (const months of ['0', '61', '1.5', 'a year', '-3']) {
    expect(() => hostedOf({ ...GOOD, SICAYA_RECORD_KEEP_MONTHS: months }), months).toThrow('SICAYA_RECORD_KEEP_MONTHS is');
  }
  // Without the switch the settings of a hosted copy stop the app, and this one is among them.
  expect(() => hostedOf({ SICAYA_RECORD_KEEP_MONTHS: '6' })).toThrow('SICAYA_RECORD_KEEP_MONTHS');
});

test.describe('the record on its own', () => {
  const root = path.resolve('.sicaya-state', 'record-tests');
  let n = 0;
  /** A folder of its own for each test. */
  const folder = (): string => path.join(root, String(++n));
  test.beforeAll(() => fs.rmSync(root, { recursive: true, force: true }));
  test.afterAll(() => fs.rmSync(root, { recursive: true, force: true }));
  const quiet = () => {};
  const linesIn = (dir: string, month: string): RecordLine[] =>
    fs
      .readFileSync(path.join(dir, `${month}.jsonl`), 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((text) => JSON.parse(text) as RecordLine);
  const [a, b, owner] = ['u-aaaa', 'u-bbbb', 'u-owner'];

  test('a line is written the moment a thing happens, and a copy that starts again works the same figures out', () => {
    const dir = folder();
    // A Monday.
    let clock = Date.parse('2027-01-04T10:00:00Z');
    const record = createRecord({ keepMonths: 13, dir, now: () => clock, log: quiet });
    expect(record.sums()).toMatchObject({ signUps: 0, people: 0 });
    expect(record.sums().since).toBeUndefined();

    record.add(a, 'signed-in', { first: true, way: 'microsoft' });
    record.add(a, 'company-started', { company: 'wrenmoor' });
    record.add(a, 'run-started', { run: 'run-2027-01-04-1', company: 'thornmere', agent: 'own', cases: 2, passed: 0, failed: 0, none: 2 });
    clock += 60_000;
    record.add(b, 'signed-in', { first: true, way: 'github' });
    record.add(b, 'run-started', { run: 'run-2027-01-04-1', company: 'thornmere', agent: 'broker-query', cases: 3, passed: 2, failed: 1, none: 0 });
    // The week after: one of them comes back.
    clock += 7 * DAY;
    record.add(a, 'signed-in', { way: 'microsoft' });
    record.add(a, 'run-started', { run: 'run-2027-01-11-1', company: 'thornmere', own: true, agent: 'own', cases: 1 });

    expect(fs.readdirSync(dir)).toEqual(['2027-01.jsonl']);
    const written = linesIn(dir, '2027-01');
    expect(written).toHaveLength(7);
    expect(written[0]).toEqual({ t: '2027-01-04T10:00:00.000Z', p: a, k: 'signed-in', first: true, way: 'microsoft' });
    expect(written[6]).toEqual({ t: '2027-01-11T10:01:00.000Z', p: a, k: 'run-started', own: true, company: 'thornmere', run: 'run-2027-01-11-1', agent: 'own', cases: 1 });

    const sums = record.sums();
    expect(sums).toMatchObject({
      since: '2027-01-04T10:00:00.000Z',
      keepMonths: 13,
      signUps: 2,
      people: 2,
      did: { startedCompany: 1, madeCompany: 0, startedRun: 2, ranTemplate: 1, ranOwn: 1, cameBack: 1 },
      refused: { notInvited: 0, blocked: 0, full: 0 },
    });
    expect(sums.weeks).toHaveLength(RECORD_WEEKS);
    // Each week is named by its Monday; the newest is last.
    expect(sums.weeks.slice(-3)).toEqual([
      { week: '2026-12-28', signUps: 0, active: 0, runs: 0, refused: 0 },
      { week: '2027-01-04', signUps: 2, active: 2, runs: 2, refused: 0 },
      { week: '2027-01-11', signUps: 0, active: 1, runs: 1, refused: 0 },
    ]);
    expect(record.runsOn('2027-01-04')).toBe(2);
    expect(record.runsOn('2027-01-11')).toBe(1);
    expect(record.runsOn('2027-01-05')).toBe(0);
    expect(record.of(a)).toEqual({ step: 3, weeks: 2 });
    expect(record.of(b)).toEqual({ step: 2, weeks: 1 });
    expect(record.of('u-nobody')).toBeUndefined();
    expect([record.knows(a), record.knows('u-nobody')]).toEqual([true, false]);
    expect([...record.lines()]).toEqual(written);

    // The app starts again: the same figures, from the file.
    const again = createRecord({ keepMonths: 13, dir, now: () => clock, log: quiet });
    expect(again.sums()).toEqual(sums);
    expect(again.of(a)).toEqual({ step: 3, weeks: 2 });

    // The app was stopped in the middle of a line. At the next start the half line goes, and nothing else is lost.
    const file = path.join(dir, '2027-01.jsonl');
    fs.appendFileSync(file, '{"t":"2027-01-11T10:02:00.000Z","p":"u-aa');
    const after = createRecord({ keepMonths: 13, dir, now: () => clock, log: quiet });
    expect(after.sums()).toEqual(sums);
    expect(fs.readFileSync(file, 'utf8')).not.toContain('2027-01-11T10:02:00');
    expect(fs.readFileSync(file, 'utf8').endsWith('}\n')).toBe(true);
    after.add(b, 'signed-in', { way: 'github' });
    expect(linesIn(dir, '2027-01')).toHaveLength(8);
    expect(linesIn(dir, '2027-01')[7]).toMatchObject({ p: b, k: 'signed-in' });
    // A whole line that lost only its line break is kept, and gets it back.
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/\n$/, ''));
    const kept = createRecord({ keepMonths: 13, dir, now: () => clock, log: quiet });
    expect([...kept.lines()]).toHaveLength(8);
    expect(fs.readFileSync(file, 'utf8').endsWith('}\n')).toBe(true);
    expect(kept.sums().did.cameBack).toBe(2);
  });

  test('nothing a person typed gets into a line, and a company of their own is named by the one it was started from', () => {
    const dir = folder();
    const record = createRecord({ keepMonths: 13, dir, now: () => Date.parse('2027-01-04T10:00:00Z'), log: quiet });
    const typed = { company: 'Project Nightjar, do not share', agent: 'my agent <b>', run: 'run-2027-01-04-1', way: 'a way\nwith a line break', limit: 'x'.repeat(200), about: 'someone@example.com', cases: 2.5, passed: -1, failed: 1e9, none: 3, first: 'yes', own: 1, more: 'a field no line has' };
    record.add(a, 'run-started', typed as never);
    // A user id that is not one the app makes names nobody: no line.
    record.add('Not An Id!', 'signed-in');
    expect(linesIn(dir, '2027-01')).toEqual([{ t: '2027-01-04T10:00:00.000Z', p: a, k: 'run-started', run: 'run-2027-01-04-1', none: 3 }]);

    const companies = new Map([
      ['thornmere', { id: 'thornmere' }],
      ['nightjar', { id: 'nightjar', own: true, startsFrom: 'thornmere' }],
      ['lost', { id: 'lost', own: true, startsFrom: 'gone' }],
      ['twice', { id: 'twice', own: true, startsFrom: 'nightjar' }],
    ]);
    const named = (id: string) => companyFields(companies.get(id)!, (other) => companies.get(other));
    expect(named('thornmere')).toEqual({ company: 'thornmere' });
    expect(named('nightjar')).toEqual({ company: 'thornmere', own: true });
    // What it was started from is gone, or is itself a person's own: only "a company of their own" is said.
    expect(named('lost')).toEqual({ own: true });
    expect(named('twice')).toEqual({ own: true });
  });

  test('what an owner does is kept and is not that owner using the copy; a person turned away is counted and not named', () => {
    const dir = folder();
    const record = createRecord({ keepMonths: 13, dir, now: () => Date.parse('2027-01-04T10:00:00Z'), log: quiet });
    record.add(owner, 'invited', { about: a });
    record.add(owner, 'removed', { about: a });
    record.add(undefined, 'refused', { why: 'not-invited', way: 'google' });
    record.add(undefined, 'refused', { why: 'not-invited', way: 'microsoft' });
    record.add(undefined, 'refused', { why: 'full', way: 'github' });
    const sums = record.sums();
    expect(sums).toMatchObject({ people: 0, signUps: 0, refused: { notInvited: 2, blocked: 0, full: 1 } });
    expect(sums.weeks[RECORD_WEEKS - 1]).toEqual({ week: '2027-01-04', signUps: 0, active: 0, runs: 0, refused: 3 });
    expect(record.knows(owner)).toBe(false);
    const written = linesIn(dir, '2027-01');
    expect(written[0]).toEqual({ t: '2027-01-04T10:00:00.000Z', p: owner, k: 'invited', about: a });
    expect(written[2]).toEqual({ t: '2027-01-04T10:00:00.000Z', k: 'refused', way: 'google', why: 'not-invited' });
  });

  test("one person's day holds only so many lines, a limit is written once an hour, and a line is held until its change is kept", () => {
    const dir = folder();
    let clock = Date.parse('2027-01-04T00:00:00Z');
    const record = createRecord({ keepMonths: 13, dir, now: () => clock, log: quiet });
    for (let i = 0; i < LINES_A_DAY + 25; i++) record.add(a, 'company-started', { company: 'wrenmoor' });
    record.add(b, 'company-started', { company: 'wrenmoor' });
    expect(linesIn(dir, '2027-01').filter((line) => line.p === a)).toHaveLength(LINES_A_DAY);
    expect(linesIn(dir, '2027-01').filter((line) => line.p === b)).toHaveLength(1);
    // A copy that starts again the same day still knows how many lines the person wrote today.
    const again = createRecord({ keepMonths: 13, dir, now: () => clock, log: quiet });
    again.add(a, 'company-started', { company: 'wrenmoor' });
    expect(linesIn(dir, '2027-01').filter((line) => line.p === a)).toHaveLength(LINES_A_DAY);
    // The next day they write again.
    clock += DAY;
    again.add(a, 'company-started', { company: 'wrenmoor' });
    expect(linesIn(dir, '2027-01').filter((line) => line.p === a)).toHaveLength(LINES_A_DAY + 1);

    const limits = () => linesIn(dir, '2027-01').filter((line) => line.k === 'limit-reached');
    again.limit(b, 'cases-a-run');
    again.limit(b, 'cases-a-run');
    again.limit(b, 'companies');
    expect(limits().map((line) => line.limit)).toEqual(['cases-a-run', 'companies']);
    clock += 61 * 60 * 1000;
    again.limit(b, 'cases-a-run');
    expect(limits()).toHaveLength(3);
    // Once an hour also across midnight, and when a limit is the first thing of a day.
    const paced = () => limits().filter((line) => line.limit === 'pace');
    clock = Date.parse('2027-01-05T23:40:00Z');
    again.limit(b, 'pace');
    clock = Date.parse('2027-01-06T00:10:00Z');
    again.limit(b, 'pace');
    again.limit(b, 'pace');
    expect(paced()).toHaveLength(1);
    clock = Date.parse('2027-01-06T00:41:00Z');
    again.limit(b, 'pace');
    expect(paced()).toHaveLength(2);
    clock = Date.parse('2027-01-08T09:00:00Z');
    again.limit(b, 'pace');
    again.limit(b, 'pace');
    expect(paced()).toHaveLength(3);

    // A route notes a line; it is written when the change is on disk (server/app.ts), and only once.
    const res = { locals: {} as Record<string, unknown> };
    const count = () => linesIn(dir, '2027-01').length;
    const before = count();
    again.note(res, 'company-made', { company: 'thornmere', own: true });
    again.note(res, 'company-started', { company: 'thornmere', own: true });
    expect(count()).toBe(before);
    again.flush(res, b);
    expect(linesIn(dir, '2027-01').slice(-2).map((line) => [line.p, line.k])).toEqual([
      [b, 'company-made'],
      [b, 'company-started'],
    ]);
    again.flush(res, b);
    expect(count()).toBe(before + 2);
    // An answer with nothing noted writes nothing.
    again.flush({ locals: {} }, b);
    expect(count()).toBe(before + 2);
  });

  test('the copy keeps so many months of the record, this month included, and the figures follow', () => {
    const dir = folder();
    let clock = Date.parse('2026-10-20T10:00:00Z');
    const said: string[] = [];
    const record = createRecord({ keepMonths: 2, dir, now: () => clock, log: (line) => said.push(line) });
    record.add(a, 'signed-in', { first: true });
    clock = Date.parse('2026-11-20T10:00:00Z');
    record.add(b, 'signed-in', { first: true });
    expect(fs.readdirSync(dir).sort()).toEqual(['2026-10.jsonl', '2026-11.jsonl']);
    expect(record.sums()).toMatchObject({ keepMonths: 2, signUps: 2, people: 2, since: '2026-10-20T10:00:00.000Z' });
    expect(said).toEqual([]);

    // December: this month and the one before it are kept. October goes with the first line of the month, so its
    // newest line, of 31 October, was never kept longer than two months.
    clock = Date.parse('2026-12-01T00:00:05Z');
    record.add(a, 'run-started', { agent: 'own', cases: 1 });
    expect(fs.readdirSync(dir).sort()).toEqual(['2026-11.jsonl', '2026-12.jsonl']);
    expect(said).toEqual(['The record: 1 month was deleted. This copy keeps 2 months of it, this month included.']);
    // The person whose sign-up went with October is still a person of the record: they started a run in December.
    expect(record.sums()).toMatchObject({ signUps: 1, people: 2, since: '2026-11-20T10:00:00.000Z' });

    // A copy that starts in January finds November too far back; one that is running finds it at its first look of a day.
    clock = Date.parse('2027-01-15T10:00:00Z');
    const january = createRecord({ keepMonths: 2, dir, now: () => clock, log: quiet });
    expect(fs.readdirSync(dir).sort()).toEqual(['2026-12.jsonl']);
    expect(january.sums()).toMatchObject({ signUps: 0, people: 1, since: '2026-12-01T00:00:05.000Z' });
    // A file that is not a month of the record is left alone.
    fs.writeFileSync(path.join(dir, 'notes.txt'), 'kept');
    clock = Date.parse('2027-02-01T00:00:01Z');
    expect(january.sums()).toMatchObject({ signUps: 0, people: 0 });
    expect(january.sums().since).toBeUndefined();
    expect(fs.readdirSync(dir).sort()).toEqual(['notes.txt']);

    // One month: this month only.
    const short = createRecord({ keepMonths: 1, dir, now: () => clock, log: quiet });
    short.add(a, 'signed-in');
    clock = Date.parse('2027-02-28T23:59:59Z');
    expect(short.sums().people).toBe(1);
    clock = Date.parse('2027-03-01T00:00:00Z');
    expect(short.sums().people).toBe(0);
    expect(fs.readdirSync(dir).sort()).toEqual(['notes.txt']);
  });

  test("when a person's data is deleted for good their lines stay as counts, and nothing in them says whose they were", () => {
    const dir = folder();
    let clock = Date.parse('2026-12-28T10:00:00Z');
    const record = createRecord({ keepMonths: 13, dir, now: () => clock, log: quiet });
    record.add(owner, 'invited', { about: a });
    clock = Date.parse('2026-12-28T11:00:00Z');
    record.add(a, 'signed-in', { first: true });
    record.add(b, 'signed-in', { first: true });
    clock = Date.parse('2027-01-04T10:30:00Z');
    record.add(a, 'run-started', { run: 'run-2027-01-04-1', agent: 'own', cases: 2 });
    record.add(owner, 'removed', { about: a });
    // Half lines from a write that was cut short: one of another person, and one of this person.
    const january = path.join(dir, '2027-01.jsonl');
    fs.appendFileSync(january, '{"t":"2027-01-04T10:31:00.000Z","p":"u-bb\n{"t":"2027-01-04T10:32:00.000Z","p":"u-aaaa","k":"sig');
    const before = record.sums();
    const whole = () => ['2026-12', '2027-01'].map((month) => fs.readFileSync(path.join(dir, `${month}.jsonl`), 'utf8')).join('');

    // A person the record never saw: nothing changes, and no file is written.
    const untouched = fs.statSync(january).mtimeMs;
    expect(record.forget('u-never')).toBe(true);
    expect(whole()).toContain('"u-aaaa","k":"sig');
    expect(fs.statSync(january).mtimeMs).toBe(untouched);

    expect(record.forget(a)).toBe(true);
    // Their id is in no file any more, not in a half line either. The half line of the other person is not
    // touched, and the file ends on a line break, so the next line starts on a line of its own.
    expect(whole()).not.toContain(a);
    expect(whole()).toContain('{"t":"2027-01-04T10:31:00.000Z","p":"u-bb\n');
    expect(whole().endsWith('\n')).toBe(true);
    const lines = [...record.lines()];
    const gone = lines[1].p!;
    expect(gone).toMatch(/^gone-[0-9a-f]{16}$/);
    expect(lines).toEqual([
      // What an owner did: as it was, and it no longer says whom it was about.
      { t: '2026-12-28T10:00:00.000Z', p: owner, k: 'invited' },
      // Their own lines: the made-up name, the day without the time of day, and no id of a run.
      { t: '2026-12-28T00:00:00.000Z', p: gone, k: 'signed-in', first: true },
      { t: '2026-12-28T11:00:00.000Z', p: b, k: 'signed-in', first: true },
      { t: '2027-01-04T00:00:00.000Z', p: gone, k: 'run-started', agent: 'own', cases: 2 },
      { t: '2027-01-04T10:30:00.000Z', p: owner, k: 'removed' },
    ]);
    // The figures are what they were: two people signed up, one of them came back and ran their own agent.
    const after = record.sums();
    expect({ ...after, since: '' }).toEqual({ ...before, since: '' });
    expect(after).toMatchObject({ signUps: 2, people: 2, did: { ranOwn: 1, cameBack: 1 }, since: '2026-12-28T00:00:00.000Z' });
    expect([record.knows(a), record.knows(gone), record.knows(b)]).toEqual([false, true, true]);
    expect(record.of(gone)).toEqual({ step: 3, weeks: 2 });
    // A copy that starts again works the same figures out from the files, and no half-written copy of a month is left.
    expect(createRecord({ keepMonths: 13, dir, now: () => clock, log: quiet }).sums()).toEqual(after);
    expect(fs.readdirSync(dir).sort()).toEqual(['2026-12.jsonl', '2027-01.jsonl']);

    // A month that cannot be rewritten: it is said, and the answer is no, so that the copy tries again (server/people.ts).
    record.add(b, 'run-started', { agent: 'own', cases: 1 });
    const inTheWay = path.join(dir, `2027-01.jsonl.${process.pid}.tmp`);
    fs.mkdirSync(inTheWay);
    const complaints: unknown[][] = [];
    const error = console.error;
    console.error = (...args: unknown[]) => void complaints.push(args);
    try {
      expect(record.forget(b)).toBe(false);
    } finally {
      console.error = error;
    }
    expect(String(complaints[0][0])).toContain("The record file 2027-01.jsonl could not be rewritten to take a deleted person's id out of it.");
    expect(fs.readFileSync(january, 'utf8')).toContain('"u-bbbb"');
    expect(record.knows(b)).toBe(true);
    // Tried again, it goes through, and the lines of both months carry one made-up name.
    fs.rmdirSync(inTheWay);
    expect(record.forget(b)).toBe(true);
    expect(whole()).not.toContain('u-bbbb');
    expect(record.sums()).toMatchObject({ signUps: 2, people: 2, did: { ranOwn: 2, cameBack: 2 } });
    expect(new Set([...record.lines()].map((line) => line.p)).size).toBe(3);
  });

  test('a person is active in a week in which they came in or started something, not when something was stopped or a limit was reached', () => {
    const dir = folder();
    // A Sunday, one minute before the next week.
    let clock = Date.parse('2027-01-03T23:59:00Z');
    const record = createRecord({ keepMonths: 13, dir, now: () => clock, log: quiet });
    record.add(a, 'signed-in', { first: true });
    record.add(a, 'run-started', { run: 'run-2027-01-03-1', agent: 'broker-query', cases: 4 });
    clock = Date.parse('2027-01-04T00:00:30Z');
    record.add(a, 'run-stopped', { run: 'run-2027-01-03-1', passed: 1, failed: 0, none: 0 });
    record.add(a, 'company-reset', { company: 'thornmere' });
    record.add(a, 'started-again');
    // An open page can reach this one with nobody at it.
    record.limit(a, 'pace');
    expect(record.of(a)).toEqual({ step: 2, weeks: 1 });
    expect(record.sums().did.cameBack).toBe(0);
    expect(record.sums().weeks.slice(-2).map((w) => [w.week, w.active])).toEqual([
      ['2026-12-28', 1],
      ['2027-01-04', 0],
    ]);
    // The lines are kept all the same.
    expect([...record.lines()].map((line) => line.k)).toEqual(['signed-in', 'run-started', 'run-stopped', 'company-reset', 'started-again', 'limit-reached']);
    // A person whose only line is such a one is a person of the record, and active in no week.
    record.limit(b, 'pace');
    expect(record.of(b)).toEqual({ step: 0, weeks: 0 });
    expect(record.sums().people).toBe(2);
    // Making a company of their own is starting something.
    record.add(b, 'company-made', { company: 'thornmere', own: true });
    expect(record.of(b)).toEqual({ step: 1, weeks: 1 });
    expect(record.sums().weeks[RECORD_WEEKS - 1].active).toBe(1);
  });

  test('after a write that failed, the end of the file is put right before the next line is written', () => {
    const dir = folder();
    const clock = Date.parse('2027-01-04T10:00:00Z');
    const record = createRecord({ keepMonths: 13, dir, now: () => clock, log: quiet });
    record.add(a, 'signed-in', { first: true });
    const file = path.join(dir, '2027-01.jsonl');
    // As a disk that fills up leaves it: half a line at the end, and the next write fails.
    fs.appendFileSync(file, '{"t":"2027-01-04T10:00:01.000Z","p":"u-bb');
    fs.chmodSync(file, 0o444);
    let refuses = false;
    try {
      fs.appendFileSync(file, '');
    } catch {
      refuses = true;
    }
    const error = console.error;
    console.error = () => {};
    try {
      if (refuses) record.add(b, 'signed-in', { first: true });
    } finally {
      console.error = error;
      fs.chmodSync(file, 0o666);
    }
    test.skip(!refuses, 'This computer writes to a file that is marked read-only.');
    // What could not be kept is not in the figures.
    expect(record.sums().signUps).toBe(1);
    record.add(b, 'signed-in', { first: true });
    const text = fs.readFileSync(file, 'utf8');
    expect(text.split('\n').filter(Boolean).map((one) => (JSON.parse(one) as RecordLine).p)).toEqual([a, b]);
    expect(text.endsWith('}\n')).toBe(true);
    expect(record.sums().signUps).toBe(2);
    expect(createRecord({ keepMonths: 13, dir, now: () => clock, log: quiet }).sums()).toEqual(record.sums());
  });

  test('where nothing is saved the lines live in memory, and a record that cannot be written never stops the app', () => {
    let clock = Date.parse('2027-01-04T10:00:00Z');
    const memory = createRecord({ keepMonths: 1, dir: null, now: () => clock, log: quiet });
    memory.add(a, 'signed-in', { first: true });
    memory.add(a, 'run-started', { agent: 'own', cases: 2 });
    expect([...memory.lines()].map((line) => line.k)).toEqual(['signed-in', 'run-started']);
    expect(memory.sums()).toMatchObject({ signUps: 1, people: 1, did: { ranOwn: 1 } });
    expect(memory.forget(a)).toBe(true);
    expect([...memory.lines()].map((line) => [/^gone-/.test(line.p!), line.t])).toEqual([
      [true, '2027-01-04T00:00:00.000Z'],
      [true, '2027-01-04T00:00:00.000Z'],
    ]);
    expect(memory.sums()).toMatchObject({ signUps: 1, people: 1 });
    clock = Date.parse('2027-03-04T10:00:00Z');
    expect(memory.sums()).toMatchObject({ signUps: 0, people: 0 });
    expect([...memory.lines()]).toEqual([]);

    // The folder of the record cannot be made: a file stands where it should be.
    const inTheWay = path.join(root, 'in-the-way');
    fs.mkdirSync(root, { recursive: true });
    fs.writeFileSync(inTheWay, 'not a folder');
    const complaints: unknown[][] = [];
    const error = console.error;
    console.error = (...args: unknown[]) => void complaints.push(args);
    try {
      const broken = createRecord({ keepMonths: 13, dir: inTheWay, now: () => clock, log: quiet });
      broken.add(a, 'signed-in', { first: true });
      broken.add(a, 'company-started', { company: 'wrenmoor' });
      // What is not kept is not in the figures, and it is said once, not at every line.
      expect(broken.sums()).toMatchObject({ signUps: 0, people: 0 });
      expect([...broken.lines()]).toEqual([]);
      expect(complaints).toHaveLength(1);
      expect(String(complaints[0][0])).toContain('A line of the record could not be written.');
    } finally {
      console.error = error;
      fs.rmSync(inTheWay, { force: true });
    }
  });

  test('the screen takes the past from the record: the runs of each day, the last seven days, and how far a person got', () => {
    const id = userIdOf(asha.email);
    // A Sunday, seven days before the day the owner looks: its run is not one of the last seven days.
    let clock = Date.parse('2027-01-03T18:00:00Z');
    const record = createRecord({ keepMonths: 13, dir: null, now: () => clock, log: quiet });
    record.add(id, 'signed-in', { first: true });
    record.add(id, 'run-started', { agent: 'broker-query', cases: 2 });
    clock = Date.parse('2027-01-04T09:00:00Z');
    record.add(id, 'run-started', { agent: 'own', cases: 1 });
    // A person who is not invited: in no row of the list, and their run counts on its day all the same.
    clock = Date.parse('2027-01-09T09:00:00Z');
    record.add('gh-12345', 'signed-in', { first: true });
    record.add('gh-12345', 'run-started', { agent: 'own', cases: 1 });
    clock = Date.parse('2027-01-10T15:00:00Z');
    record.add(id, 'run-started', { agent: 'own', cases: 1 });
    record.add(id, 'run-started', { agent: 'own', cases: 1 });

    const list = new Set<string>([asha.email]);
    const people = createPeople({ invited: { has: (x) => list.has(x), count: () => list.size, addresses: () => [...list] }, blocked: NOBODY_BLOCKED, owners: [olga.email], keepDays: 30, forgetData: () => true, file: null, now: () => clock, log: quiet });
    const activity = createActivity({ people, limits: { companies: 2, runs: 3, dataMb: 20 } as Limits, peek: () => undefined, record, now: () => clock });
    const seen = activity.answer(olga.email);
    expect(seen.days).toHaveLength(14);
    expect(seen.days.filter((d) => d.runs > 0)).toEqual([
      { day: '2027-01-03', runs: 1 },
      { day: '2027-01-04', runs: 1 },
      { day: '2027-01-09', runs: 1 },
      { day: '2027-01-10', runs: 2 },
    ]);
    // Today and the six days before it: the last seven bars.
    expect(seen.totals.runsLately).toBe(4);
    expect(seen.totals.runsLately).toBe(seen.days.slice(-7).reduce((sum, d) => sum + d.runs, 0));
    // She keeps nothing here; the record still says how far she got, and that she came back in a later week.
    expect(seen.people.find((p) => p.address === asha.email)).toMatchObject({ runs: 0, step: 3, cameBack: true });
    expect(seen.record).toMatchObject({ since: '2027-01-03T18:00:00.000Z', signUps: 2, people: 2, did: { startedRun: 2, ranTemplate: 1, ranOwn: 2, cameBack: 1 } });
  });

  test('a line as a row of the file for a spreadsheet', () => {
    const names = new Map([
      [a, 'asha.rao@northwind.example'],
      [owner, '=cmd@evil.example'],
    ]);
    expect(RECORD_COLUMNS).toHaveLength(16);
    const row = (line: RecordLine) => csvRow(line, names);
    expect(row({ t: '2027-01-04T10:00:00.000Z', p: a, k: 'signed-in', first: true, way: 'microsoft' })).toBe('2027-01-04T10:00:00.000Z,asha.rao@northwind.example,signed-in,,,,,,,,,,,microsoft,yes,\r\n');
    expect(row({ t: '2027-01-04T10:00:00.000Z', p: b, k: 'run-started', company: 'thornmere', own: true, agent: 'own', cases: 2, passed: 0, failed: 0, none: 2, run: 'run-2027-01-04-1' })).toBe(
      '2027-01-04T10:00:00.000Z,u-bbbb,run-started,thornmere,yes,own,2,0,0,2,run-2027-01-04-1,,,,,\r\n',
    );
    // A value a spreadsheet would read as a formula gets an apostrophe in front.
    expect(row({ t: '2027-01-04T10:00:00.000Z', p: owner, k: 'invited', about: a })).toBe("2027-01-04T10:00:00.000Z,'=cmd@evil.example,invited,,,,,,,,,,,,,asha.rao@northwind.example\r\n");
    expect(row({ t: '2027-01-04T10:00:00.000Z', k: 'refused', why: 'not-invited', way: 'google' })).toBe('2027-01-04T10:00:00.000Z,,refused,,,,,,,,,,not-invited,google,,\r\n');
    for (const line of [row({ t: '2027-01-04T10:00:00.000Z', p: a, k: 'signed-in' })]) expect(line.split(',')).toHaveLength(RECORD_COLUMNS.length);
  });
});

const asPerson = async (browser: Browser, who: { email: string; name: string }) => {
  const context = await browser.newContext({ baseURL });
  await signInApi(context.request, 'microsoft', atMicrosoft(who));
  return context;
};
const activity = async (ctx: APIRequestContext): Promise<ActivityAnswer> => {
  const r = await ctx.get('/api/activity');
  expect(r.status()).toBe(200);
  return r.json();
};
/** The file for a spreadsheet, as rows of values. None of its values holds a comma or a quote. */
const fileOf = async (ctx: APIRequestContext): Promise<{ text: string; rows: string[][] }> => {
  const r = await ctx.get('/api/activity/record.csv');
  expect(r.status()).toBe(200);
  expect(r.headers()['content-type']).toBe('text/csv; charset=utf-8');
  expect(r.headers()['content-disposition']).toMatch(/^attachment; filename="sicaya-activity-\d{4}-\d{2}-\d{2}\.csv"$/);
  const text = await r.text();
  const [head, ...rows] = text.split('\r\n').filter(Boolean);
  expect(head).toBe(RECORD_COLUMNS.join(','));
  return { text, rows: rows.map((row) => row.split(',')) };
};
const COL = Object.fromEntries(RECORD_COLUMNS.map((name, i) => [name, i])) as Record<(typeof RECORD_COLUMNS)[number], number>;

test('the record is for owners: to a member, and to nobody, the file is not there', async ({ browser, request }) => {
  expect((await request.get('/api/activity/record.csv')).status()).toBe(401);
  const member = await asPerson(browser, asha);
  expect((await member.request.get('/api/activity/record.csv')).status()).toBe(404);
  await member.close();
});

test('what a person does goes into the record: the owner sees it week by week, as steps, and as a file', async ({ browser }) => {
  const owner = await asPerson(browser, olga);
  // A person nobody saw before, so her first sign-in is a sign-up.
  const who = { email: `rita.${Date.now().toString(36)}@elsewhere.example`, name: 'Rita Okoye' };
  const before = (await activity(owner.request)).record!;
  expect(before).toMatchObject({ keepMonths: 13 });
  expect(before.weeks).toHaveLength(RECORD_WEEKS);
  expect((await owner.request.post('/api/people', { data: { address: who.email } })).status()).toBe(200);
  const person = await asPerson(browser, who);
  try {
    // A company of her own, under a name only she is to know.
    const secret = `Nightjar ${Date.now().toString(36)}`;
    const made = await person.request.post('/api/companies', { data: { name: secret, startsFrom: 'thornmere' } });
    expect(made.status(), await made.text()).toBe(201);
    const ownId = (await made.json()).id as string;
    expect(ownId).toContain('nightjar');
    expect((await person.request.post(`/api/companies/${ownId}/start`)).status()).toBe(200);
    // Asked again for a company that is running: nothing started, so no second line.
    expect((await person.request.post(`/api/companies/${ownId}/start`)).status()).toBe(200);
    // Thornmere runs from the start: nobody started it.
    expect((await person.request.post('/api/companies/thornmere/start')).status()).toBe(200);
    expect((await person.request.post(`/api/companies/${ownId}/reset`)).status()).toBe(200);

    const casesOf = async (company: string, n: number): Promise<string[]> => {
      const { company: held } = await (await person.request.get(`/api/companies/${company}`)).json();
      const ids = (held.cases as { id: string }[]).slice(0, n).map((c) => c.id);
      expect(ids).toHaveLength(n);
      return ids;
    };
    const start = async (company: string, n: number): Promise<string> => {
      const started = await person.request.post('/api/runs', { data: { companyId: company, caseIds: await casesOf(company, n), agent: { kind: 'own' } } });
      expect(started.status(), await started.text()).toBe(201);
      return (await started.json()).id as string;
    };
    const runOf = async (id: string) => (await (await person.request.get(`/api/runs/${id}`)).json()).run as { status: string; counts: { done: number; passed: number; failed: number; noResult?: number } };
    const first = await start('thornmere', 2);
    // On her own company, and stopped while it plays: as many cases as a run holds here, so it is still going.
    const stopped = await start(ownId, LIMITS.casesARun);
    expect((await person.request.post(`/api/runs/${stopped}/stop`)).status()).toBe(200);
    const endedAtStop = (await runOf(stopped)).counts.done;
    expect(endedAtStop).toBeLessThan(LIMITS.casesARun);
    // Stopped already: nothing is stopped, so no second line.
    expect((await person.request.post(`/api/runs/${stopped}/stop`)).status()).toBe(200);
    await expect.poll(async () => (await runOf(first)).status, { timeout: 20_000 }).toBe('done');
    const ended = (await runOf(first)).counts;
    // More cases than one run holds here: refused, and the limit is noted once however often she tries.
    const tooMany = { companyId: 'thornmere', caseIds: Array.from({ length: LIMITS.casesARun + 1 }, (_unused, i) => `case-${i}`), agent: { kind: 'own' } };
    expect((await person.request.post('/api/runs', { data: tooMany })).status()).toBe(400);
    expect((await person.request.post('/api/runs', { data: tooMany })).status()).toBe(400);
    // A request that is refused for another reason writes nothing.
    expect((await person.request.post('/api/companies/no-such-company/start')).status()).toBe(404);

    const seen = await activity(owner.request);
    const after = seen.record!;
    expect(after.signUps).toBe(before.signUps + 1);
    expect(after.people).toBe(before.people + 1);
    expect(after.since).toBeTruthy();
    const [was, now] = [before.weeks[RECORD_WEEKS - 1], after.weeks[RECORD_WEEKS - 1]];
    expect(now.week).toBe(was.week);
    expect(now).toMatchObject({ signUps: was.signUps + 1, active: was.active + 1, runs: was.runs + 2 });
    expect(after.did).toEqual({
      ...before.did,
      startedCompany: before.did.startedCompany + 1,
      madeCompany: before.did.madeCompany + 1,
      startedRun: before.did.startedRun + 1,
      ranOwn: before.did.ranOwn + 1,
    });
    // The person in the list: as far as her own agent, and the runs of today are counted kept or not.
    expect(seen.people.find((p) => p.address === who.email)).toMatchObject({ step: 3, runs: 2, ownCompanies: 1, started: 1, signIns: 1 });
    expect(seen.people.find((p) => p.address === who.email)?.cameBack).toBeUndefined();
    expect(seen.days[13].runs).toBeGreaterThanOrEqual(2);

    const { text, rows } = await fileOf(owner.request);
    const hers = rows.filter((row) => row[COL.person] === who.email);
    expect(hers.map((row) => row[COL.what])).toEqual(['signed-in', 'company-made', 'company-started', 'company-reset', 'run-started', 'run-started', 'run-stopped', 'limit-reached']);
    const [signedIn, made_, startedCompany, resetCompany, firstRun, secondRun, stop, limit] = hers;
    expect([signedIn[COL.sign_up], signedIn[COL.way]]).toEqual(['yes', 'microsoft']);
    // Her own company is named by the one it was started from.
    for (const row of [made_, startedCompany, resetCompany, secondRun]) expect([row[COL.company], row[COL.own_company]], row[COL.what]).toEqual(['thornmere', 'yes']);
    expect([firstRun[COL.company], firstRun[COL.own_company], firstRun[COL.agent], firstRun[COL.cases]]).toEqual(['thornmere', '', 'own', '2']);
    // How the cases of a scripted run are going to end is known when it starts: the line said then what the run shows now.
    expect([firstRun[COL.passed], firstRun[COL.failed], firstRun[COL.no_result]]).toEqual([String(ended.passed), String(ended.failed), String(ended.noResult ?? 0)]);
    expect(ended.passed + ended.failed + (ended.noResult ?? 0)).toBe(2);
    expect(firstRun[COL.run]).toBe(first);
    expect(first).toMatch(/^run-\d{4}-\d{2}-\d{2}-\d+$/);
    expect(secondRun[COL.cases]).toBe(String(LIMITS.casesARun));
    // Stopped part way: the line holds how many of its cases had ended by then.
    expect(stop[COL.run]).toBe(stopped);
    expect(Number(stop[COL.passed]) + Number(stop[COL.failed]) + Number(stop[COL.no_result])).toBe(endedAtStop);
    expect(limit[COL.limit]).toBe('cases-a-run');
    // What the owner did is a line about her.
    expect(rows.some((row) => row[COL.what] === 'invited' && row[COL.person] === olga.email && row[COL.about] === who.email)).toBe(true);
    // Nothing she typed is in the file: not the name of her company, and not the id made from it.
    expect(text).not.toContain(secret);
    expect(text.toLowerCase()).not.toContain('nightjar');
    expect(text).not.toContain(who.name);

    // Her runs are no longer kept: the figures of the day stay, the runs she keeps are none.
    expect((await person.request.post('/api/reset')).status()).toBe(204);
    const later = await activity(owner.request);
    expect(later.people.find((p) => p.address === who.email)).toMatchObject({ runs: 0, step: 3 });
    expect(later.days[13].runs).toBe(seen.days[13].runs);
    expect(later.record!.weeks[RECORD_WEEKS - 1].runs).toBe(now.runs);

    // Removed by the owner: a line about her, and her earlier lines still name her until her data is deleted.
    expect((await owner.request.post('/api/people/remove', { data: { address: who.email } })).status()).toBe(200);
    const end = await fileOf(owner.request);
    expect(end.rows.filter((row) => row[COL.about] === who.email).map((row) => row[COL.what])).toEqual(['invited', 'removed']);
    // "Start again" is the last thing she did.
    expect(end.rows.filter((row) => row[COL.person] === who.email).map((row) => row[COL.what])).toEqual([...hers.map((row) => row[COL.what]), 'started-again']);
    expect(end.rows.some((row) => row[COL.person] === userIdOf(who.email))).toBe(false);
  } finally {
    await person.request.post('/api/reset').catch(() => undefined);
    await owner.request.post('/api/people/remove', { data: { address: who.email } }).catch(() => undefined);
    await person.close();
    await owner.close();
  }
});

test('a person who is turned away at sign-in is counted by the reason, and not named', async ({ browser, playwright }) => {
  const owner = await asPerson(browser, olga);
  const ctx = await playwright.request.newContext({ baseURL });
  try {
    const before = (await activity(owner.request)).record!;
    // Not invited.
    expect((await signInApi(ctx, 'microsoft', atMicrosoft(mallory))).url()).toBe(`${baseURL}/sign-in`);
    expect((await noteOf(ctx))?.kind).toBe('not-invited');
    // Invited, and blocked by the owner on the People screen.
    expect((await owner.request.post('/api/people/block', { data: { address: cara.email } })).status()).toBe(200);
    expect((await signInApi(ctx, 'google', atGoogle(cara))).url()).toBe(`${baseURL}/sign-in`);
    expect((await noteOf(ctx))?.kind).toBe('blocked');
    expect((await owner.request.post('/api/people/unblock', { data: { address: cara.email } })).status()).toBe(200);

    const after = (await activity(owner.request)).record!;
    expect(after.refused).toEqual({ ...before.refused, notInvited: before.refused.notInvited + 1, blocked: before.refused.blocked + 1 });
    expect(after.weeks[RECORD_WEEKS - 1].refused).toBe(before.weeks[RECORD_WEEKS - 1].refused + 2);
    // Nobody was added to the people of the record, and nobody signed up.
    expect([after.people, after.signUps]).toEqual([before.people, before.signUps]);
    const { rows } = await fileOf(owner.request);
    const turned = rows.filter((row) => row[COL.what] === 'refused').slice(-2);
    expect(turned.map((row) => [row[COL.person], row[COL.why], row[COL.way], row[COL.about]])).toEqual([
      ['', 'not-invited', 'microsoft', ''],
      ['', 'blocked', 'google', ''],
    ]);
    // What the owner did is a line of the owner's, about the person it was done to.
    const about = rows.filter((row) => row[COL.about] === cara.email).slice(-2);
    expect(about.map((row) => [row[COL.person], row[COL.what]])).toEqual([
      [olga.email, 'blocked'],
      [olga.email, 'unblocked'],
    ]);
  } finally {
    await owner.request.post('/api/people/unblock', { data: { address: cara.email } }).catch(() => undefined);
    await ctx.dispose();
    await owner.close();
  }
});

test('GitHub open to anyone: a person who is not invited is a sign-up too, and the record names them by a number only', async ({ browser, playwright }) => {
  test.skip(!githubOpen, 'GitHub is for invited people in this run. Run with HOSTED_E2E_GITHUB_OPEN=1 for the copy where it is open to anyone.');
  const owner = await asPerson(browser, olga);
  const ctx = await playwright.request.newContext({ baseURL });
  try {
    const before = (await activity(owner.request)).record!;
    // A GitHub account nobody saw before.
    const account = 700_000 + (Date.now() % 100_000);
    const who = { email: `zed.${account}@elsewhere.example`, name: 'Zed Quill' };
    const plan = atGitHub(who, { id: account, login: `zed-${account}` });
    expect((await signInApi(ctx, 'github', plan)).url()).toBe(`${baseURL}/companies`);
    const me = await whoAmI(ctx);
    expect(me?.id).toMatch(/^g-[0-9a-f]{32}$/);
    expect((await ctx.post('/api/companies/wrenmoor/start')).status()).toBe(200);
    // Out and in again: a sign-in, and no second sign-up.
    expect((await ctx.delete('/api/session')).status()).toBe(204);
    expect((await signInApi(ctx, 'github', plan)).url()).toBe(`${baseURL}/companies`);

    const seen = await activity(owner.request);
    const after = seen.record!;
    expect([after.signUps, after.people, after.did.startedCompany]).toEqual([before.signUps + 1, before.people + 1, before.did.startedCompany + 1]);
    // They are in the figures of the copy, and not in the list of people, which holds the invited.
    expect(seen.people.some((p) => p.address === who.email)).toBe(false);
    const { text, rows } = await fileOf(owner.request);
    expect(rows.filter((row) => row[COL.person] === me!.id).map((row) => [row[COL.what], row[COL.sign_up], row[COL.way], row[COL.company]])).toEqual([
      ['signed-in', 'yes', 'github', ''],
      ['company-started', '', '', 'wrenmoor'],
      ['signed-in', '', 'github', ''],
    ]);
    expect(text).not.toContain(who.email);
    expect(text).not.toContain(String(account));
  } finally {
    await ctx.post('/api/reset').catch(() => undefined);
    await ctx.dispose();
    await owner.close();
  }
});

test('the Activity screen shows the past: week by week, how far people got, and the record to download', async ({ page, browser }) => {
  const problems: string[] = [];
  page.on('console', (m) => void (m.type() === 'error' && problems.push(m.text())));
  const member = await asPerson(browser, asha);
  try {
    expect((await member.request.post('/api/reset')).status()).toBe(204);
    const { company } = await (await member.request.get('/api/companies/thornmere')).json();
    const cases = (company.cases as { id: string }[]).slice(0, 2).map((c) => c.id);
    expect((await member.request.post('/api/runs', { data: { companyId: 'thornmere', caseIds: cases, agent: { kind: 'own' } } })).status()).toBe(201);

    // Before a person signs in, the page says what is kept.
    await page.goto('/sign-in');
    await expect(page.getByText('The owners of this copy can see when you sign in and what you do here. They do not see what your companies or runs hold.')).toBeVisible();
    // The whole list is one click away, with how long the record is kept.
    const list = page.getByText(
      'The companies you start or make, the runs you start or stop and how their cases ended, which agent template a run used or that it used your own agent, what you reset, the limits you reach, how much data you keep, and the time of each. The record of it is kept for up to 13 months.',
    );
    await expect(list).toBeHidden();
    await page.getByText('What they see', { exact: true }).click();
    await expect(list).toBeVisible();

    await signIn(page, 'microsoft', atMicrosoft(olga));
    await expect(page).toHaveURL(/\/companies$/);
    await page.goto('/activity');
    await expect(page.getByRole('heading', { level: 1, name: 'Activity' })).toBeVisible();
    for (const label of ['May sign in', 'Signed up', 'Active in the last 7 days', 'Runs in the last 7 days']) {
      await expect(page.getByText(label, { exact: true })).toBeVisible();
    }

    await expect(page.getByRole('heading', { level: 2, name: /Week by week/ })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'People who signed up' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'People who were active' })).toBeVisible();
    await expect(page.getByRole('list', { name: `People who signed up in each of the last ${RECORD_WEEKS} weeks` }).getByRole('listitem')).toHaveCount(RECORD_WEEKS);
    const active = page.getByRole('list', { name: `People who were active in each of the last ${RECORD_WEEKS} weeks` }).getByRole('listitem');
    await expect(active).toHaveCount(RECORD_WEEKS);
    // This week: the owner and the member at the least.
    await expect(active.last()).toHaveAccessibleName(/: \d+ people were active$/);

    await expect(page.getByRole('heading', { level: 2, name: /How far people got/ })).toBeVisible();
    const steps = page.getByRole('list', { name: 'How many people did each of these at least once' }).getByRole('listitem');
    await expect(steps).toHaveText([/^Started a company/, /^Made a company of their own/, /^Started a run/, /^Ran an agent template/, /^Ran their own agent/, /^Came back in a later week/]);
    await expect(steps.nth(4)).toContainText(/[1-9]\d* of \d+/);

    const row = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: asha.email }) });
    await expect(row).toContainText('Ran their own agent');
    await expect(row).toContainText(/\d+ sign-ins?/);
    await expect(page.getByRole('columnheader').nth(2)).toHaveText('Got as far as');

    await expect(page.getByRole('heading', { level: 2, name: 'The record' })).toBeVisible();
    await expect(page.getByText('It never holds a name a person typed, or anything their companies or runs hold. A line is kept for up to 13 months.')).toBeVisible();
    await expect(page.getByText('When the data of a removed person is deleted, their lines stay as counts: without their name, and with the day in place of the time.')).toBeVisible();
    await expect(page.getByText('A person is active in a week in which they signed in, started or made a company, or started a run.')).toBeVisible();
    const link = page.getByRole('link', { name: 'Download the record' });
    await expect(link).toHaveAttribute('href', '/api/activity/record.csv');
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    expect(download.suggestedFilename()).toMatch(/^sicaya-activity-\d{4}-\d{2}-\d{2}\.csv$/);
    const saved = fs.readFileSync(await download.path(), 'utf8');
    expect(saved.split('\r\n')[0]).toBe(RECORD_COLUMNS.join(','));
    expect(saved).toContain(`${asha.email},run-started,thornmere,,own,2,`);
    expect(problems).toEqual([]);
  } finally {
    await member.request.post('/api/reset').catch(() => undefined);
    await member.close();
  }
});
