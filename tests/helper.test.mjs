// Run: node --test tests/*.mjs(needs Node 22 or newer, and python3)
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import worker, {every, due} from '../cloud/worker.js';

const MIN = 60e3, holidays = {'2026-12-25': 'Christmas'}, at = s => Date.parse(s + ':00+05:30');
const env = {REPO: 'a/b', SITE: 'https://a.github.io/b', GITHUB_TOKEN: 'secret-token', MODEL: 'm'};

test('minutes between extractions', () => {
  for (const [t, n] of [['2026-12-24T09:25', 360], ['2026-12-24T09:30', 5], ['2026-12-24T15:30', 5], ['2026-12-24T15:31', 360], ['2026-12-25T11:00', 540], ['2026-12-26T11:00', 540], ['2026-12-27T23:59', 540], ['2026-12-28T00:00', 360]])
    assert.equal(every(at(t), holidays), n, t);
});

test('a week looked at every 5 minutes', () => {
  let last = at('2026-12-20T18:30'); const runs = [];
  for (let t = at('2026-12-21T00:00'); t < at('2026-12-28T00:00'); t += 5 * MIN) if (due(t, last, holidays)) { runs.push(new Date(t + 330 * MIN).toISOString().slice(5, 16)); last = t + 40e3; }
  const day = d => runs.filter(r => r.startsWith(d)).map(r => r.slice(6));
  assert.equal(day('12-22').filter(t => t >= '09:30' && t <= '15:30').length, 73);
  assert.deepEqual(day('12-22').filter(t => t < '09:30' || t > '15:30'), ['03:30', '21:30']);
  assert.deepEqual([...day('12-25'), ...day('12-26'), ...day('12-27')], ['06:30', '15:30', '00:30', '09:30', '18:30', '03:30', '12:30', '21:30']);
});

test('collect.py keeps the same timetable', () => {
  const times = []; for (let t = at('2026-12-24T00:00'); t < at('2026-12-29T00:00'); t += 7 * MIN) times.push(t);
  const out = execFileSync('python3', ['-c', `import sys,json;sys.path.insert(0,'build');import collect as c;from datetime import datetime
print(json.dumps([c.every(datetime.fromtimestamp(t/1000,c.IST),${JSON.stringify(holidays)}) for t in json.load(sys.stdin)]))`], {input: JSON.stringify(times), cwd: new URL('..', import.meta.url)});
  assert.deepEqual(JSON.parse(out), times.map(t => every(t, holidays)));
});

const post = (path, body, origin = 'https://a.github.io') => new Request('https://h.dev' + path, {method: 'POST', headers: {Origin: origin}, body: body && JSON.stringify(body)});
function mock(run) {
  const calls = [];
  globalThis.fetch = async (u, o = {}) => { calls.push([o.method || 'GET', String(u)]); return String(u).endsWith('dispatches') ? Response.json({}) : Response.json({workflow_runs: run ? [run] : []}); };
  return calls;
}
const ago = m => new Date(Date.now() - m * MIN).toISOString();

test('the button', async () => {
  let calls = mock({status: 'completed', created_at: ago(9)});
  let r = await worker.fetch(post('/run'), env); const body = await r.text();
  assert.equal(body, '{"state":"started"}'); assert.equal(calls.length, 2); assert.equal(r.headers.get('Access-Control-Allow-Origin'), 'https://a.github.io');
  assert(!JSON.stringify([...r.headers]).includes('secret-token'));
  calls = mock({status: 'in_progress', created_at: ago(3)}); assert.equal((await (await worker.fetch(post('/run'), env)).json()).state, 'running'); assert.equal(calls.length, 1);
  calls = mock({status: 'completed', created_at: ago(1)}); assert.equal((await (await worker.fetch(post('/run'), env)).json()).state, 'recent'); assert.equal(calls.length, 1);
  calls = mock(); assert.equal((await worker.fetch(post('/run', null, 'https://evil.example'), env)).status, 403); assert.equal(calls.length, 0);
});

test('the chat', async () => {
  let got; const e = {...env, AI: {run: async (m, o) => (got = o, {response: ' Mixed [1] '})}};
  assert.deepEqual(await (await worker.fetch(post('/chat', {question: 'Tone?', items: '[1] x'}), e)).json(), {text: 'Mixed [1]'});
  assert.match(got.messages[0].content, /Never predict prices/); assert.match(got.messages[1].content, /\[1\] x/);
  assert.equal((await worker.fetch(post('/chat', {question: '', items: 'x'}), e)).status, 400);
  assert.equal((await worker.fetch(post('/chat', {question: 'a', items: 'x'.repeat(50000)}), e)).status, 413);
  const full = {...env, AI: {run: async () => { throw Error('4006: you have used up your daily free allocation of 10,000 neurons'); }}};
  assert.equal((await worker.fetch(post('/chat', {question: 'a', items: 'x'}), full)).status, 429);
});

test('the clock', async t => {
  const look = async (now, last, broken) => {
    t.mock.timers.enable({apis: ['Date'], now: at(now)}); let sent = 0, p;
    globalThis.fetch = async (u, o = {}) => { u = String(u);
      if (u.includes('/data/')) return broken ? new Response('', {status: 404}) : Response.json(u.includes('runs.json') ? [{time: last + ':30+05:30'}] : {holidays});
      if (o.method === 'POST') sent++; return Response.json({workflow_runs: []}); };
    worker.scheduled({}, env, {waitUntil: x => { p = x; }}); await p; t.mock.timers.reset(); return sent;
  };
  assert.equal(await look('2026-12-24T10:05', '2026-12-24T10:00'), 1, 'market hours, 5 minutes later');
  assert.equal(await look('2026-12-24T16:00', '2026-12-24T15:30'), 0, 'after hours, too soon');
  assert.equal(await look('2026-12-25T11:00', '2026-12-25T06:30'), 0, 'holiday, too soon');
  assert.equal(await look('2026-12-26T12:00', '2026-12-26T02:00'), 1, 'weekend, 9 hours passed');
  assert.equal(await look('2026-12-24T10:05', '', true), 1, 'site unreadable in market hours');
  assert.equal(await look('2026-12-24T20:05', '', true), 0, 'site unreadable outside them');
});
