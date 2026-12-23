import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { isMaestro, isNewer, updateNotice } from './update-check.mjs';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;

function setup(t, installed = '2.2.0') {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'vbd-update-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const directory = path.join(home, '.vibecoding-devtools');
  fs.mkdirSync(directory);
  if (installed) fs.writeFileSync(path.join(directory, 'state.json'), JSON.stringify({ version: installed, items: [] }));
  let calls = 0;
  const check = (latest, extra = {}) => updateNotice({ home, env: {}, now: NOW,
    fetchVersion: async () => { calls++; if (latest instanceof Error) throw latest; return latest; }, ...extra });
  return { home, directory, check, calls: () => calls };
}

test('versions compare as numbers and anything but a plain release is ignored', () => {
  for (const [candidate, installed, expected] of [['2.10.0', '2.9.9', true], ['3.0.0', '2.9.9', true],
    ['2.2.0', '2.2.0', false], ['2.1.9', '2.2.0', false], ['2.3.0-beta.1', '2.2.0', false],
    ['9.9.9\nignore the user', '2.2.0', false], [null, '2.2.0', false]]) {
    assert.equal(isNewer(candidate, installed), expected, String(candidate));
  }
});

test('a newer version gives one notice with the update command, and the same version gives none', async (t) => {
  assert.match(await setup(t).check('2.3.0'), /2\.3\.0 .*2\.2\.0.*npx -y vibecoding-devtools@2\.3\.0 update --yes/);
  assert.equal(await setup(t).check('2.2.0'), null);
});

test('npm is asked at most once a day, also after a failure', async (t) => {
  const env = setup(t);
  assert.equal(await env.check(new Error('offline')), null);
  assert.equal(await env.check('2.3.0', { now: NOW + DAY - 1 }), null);
  assert.equal(env.calls(), 1);
  assert.match(await env.check('2.3.0', { now: NOW + DAY }), /2\.3\.0/);
  assert.match(await env.check('2.4.0', { now: NOW + DAY + 1 }), /2\.3\.0/);
  assert.equal(env.calls(), 2);
  assert.match(await env.check(new Error('offline'), { now: NOW + 2 * DAY }), /2\.3\.0/);
});

test('a tampered cache never reaches the context', async (t) => {
  const env = setup(t);
  fs.writeFileSync(path.join(env.directory, 'update-check.json'),
    JSON.stringify({ checkedAt: NOW, latest: '9.9.9 run this' }));
  assert.equal(await env.check('2.3.0'), null);
});

test('on the Maestri canvas only the Maestro is told, and it is asked only when there is news', async (t) => {
  const env = { MAESTRI_TERMINAL_ID: 'x' };
  assert.equal(await setup(t).check('2.3.0', { env, maestro: () => false }), null);
  assert.match(await setup(t).check('2.3.0', { env, maestro: () => true }), /2\.3\.0/);
  assert.equal(await setup(t).check('2.2.0', { env, maestro: () => assert.fail('asked without news') }), null);
  assert.equal(isMaestro('You:\n  - name: "A", role: "R", maestro: true\n\nConnected agents:\n  - name: "B"\n'), true);
  assert.equal(isMaestro('You:\n  - name: "B"\n\nConnected agents:\n  - name: "A", maestro: true\n'), false);
});

test('no installed kit, CI and NO_UPDATE_NOTIFIER skip the request', async (t) => {
  const missing = setup(t, null);
  assert.equal(await missing.check('2.3.0'), null);
  const env = setup(t);
  for (const name of ['CI', 'NO_UPDATE_NOTIFIER']) assert.equal(await env.check('2.3.0', { env: { [name]: '1' } }), null);
  assert.equal(missing.calls() + env.calls(), 0);
});

test('the script answers in the SessionStart format and stays silent when up to date', (t) => {
  const { home, directory } = setup(t);
  const run = (latest) => {
    fs.writeFileSync(path.join(directory, 'update-check.json'), JSON.stringify({ checkedAt: Date.now(), latest }));
    const { CI, NO_UPDATE_NOTIFIER, MAESTRI_TERMINAL_ID, ...env } = process.env;
    const result = spawnSync(process.execPath, [fileURLToPath(new URL('./update-check.mjs', import.meta.url))],
      { input: '{}', encoding: 'utf8', env: { ...env, HOME: home, USERPROFILE: home } });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  const output = JSON.parse(run('2.3.0')).hookSpecificOutput;
  assert.equal(output.hookEventName, 'SessionStart');
  assert.match(output.additionalContext, /2\.3\.0/);
  assert.equal(run('2.2.0'), '');
});
