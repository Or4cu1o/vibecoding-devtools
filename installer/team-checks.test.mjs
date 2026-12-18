import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { everywherePlugins, missingPrerequisites, realTools, resolveAgents } from './team-checks.mjs';

const manifest = {
  presets: [{ name: 'Lead', command: 'claude --model claude-opus-5-5 --add-dir ../../..', maestro: true }],
  agents: [
    { name: 'A', command: 'codex --no-daemon -m gpt-x -c model_reasoning_effort=low' },
    { name: 'B', command: 'agy --model gemini-x --effort low' },
    { name: 'C', preset: 'Lead' },
  ],
};
const codexList = (...slugs) => JSON.stringify({ models: slugs.map((slug) => ({ slug })) });
const agyList = (...ids) => `Fetching available models...\n${ids.map((id) => `${id}\tName of ${id}`).join('\n')}\n`;
const tools = (over = {}) => ({
  onPath: () => true,
  codexModels: () => codexList('gpt-x'),
  agyModels: () => agyList('gemini-x'),
  claudePlugins: () => JSON.stringify([{ id: 'ecc@ecc', scope: 'user', enabled: true }]),
  ...over,
});

test('nothing is missing when the CLIs, models and ECC are there', () => {
  assert.deepEqual(missingPrerequisites(manifest, tools()), []);
  assert.deepEqual(resolveAgents(manifest, tools()), { models: new Map([['A', 'gpt-x'], ['B', 'gemini-x']]), unavailable: [] });
});

test('plugin output that is not a list is a named problem; entries without an id are ignored', () => {
  const problems = missingPrerequisites(manifest, tools({ claudePlugins: () => '{}' }));
  assert.match(problems.join('\n'), /could not run claude plugin list --json: unexpected output/);
  assert.deepEqual(everywherePlugins('[{}, {"id":"a@b","scope":"user","enabled":true}]'), ['a@b']);
});

test('whole-run problems are listed together: maestri or a preset CLI, an unknown --model agent, ECC', () => {
  const problems = missingPrerequisites(manifest, tools({
    onPath: (bin) => bin !== 'maestri',
    claudePlugins: () => JSON.stringify([{ id: 'impeccable@impeccable', scope: 'user', enabled: true }]),
  }), { overrides: new Map([['Z', 'any']]) });
  assert.deepEqual(problems, [
    'maestri is not on PATH',
    '--model Z=...: no agent of this run named "Z" has its own launch command',
    'ECC is not installed in Claude Code (claude plugin list shows no ecc@): the Team Maestro role uses /ecc:plan',
  ]);
});

test('each agent runs the first listed model its CLI has; --model overrides; Claude takes the first offline', () => {
  const listed = {
    ...manifest,
    agents: [
      { name: 'A', command: 'codex -m {model}', models: ['gpt-new', 'gpt-x'] },
      { name: 'B', command: 'agy --model {model}', models: ['gemini-big', 'gemini-x'] },
      { name: 'E', command: 'claude --model {model}', models: ['claude-a', 'claude-b'] },
    ],
  };
  assert.deepEqual(resolveAgents(listed, tools()).models,
    new Map([['A', 'gpt-x'], ['B', 'gemini-x'], ['E', 'claude-a']]));
  const picked = resolveAgents(listed, tools({ agyModels: () => agyList('gemini-big', 'gemini-x') }),
    { overrides: new Map([['B', 'gemini-x']]) });
  assert.equal(picked.models.get('B'), 'gemini-x');
});

test('an agent whose CLI is missing, lists none of its models or fails to list them is unavailable, not fatal', () => {
  const broken = () => {
    throw Object.assign(new Error('exit 1'), { stderr: Buffer.from('codex broke\nmore') });
  };
  const two = { ...manifest, agents: [...manifest.agents, { name: 'D', command: 'codex -m gpt-x' }] };
  assert.deepEqual(resolveAgents(two, tools({ onPath: (bin) => bin !== 'agy', codexModels: broken })).unavailable, [
    { name: 'A', reason: 'could not run codex debug models: codex broke' },
    { name: 'B', reason: 'agy is not on PATH' },
    { name: 'D', reason: 'could not run codex debug models: codex broke' },
  ]);
  assert.deepEqual(resolveAgents(manifest, tools({ agyModels: () => agyList('gemini-y') })).unavailable,
    [{ name: 'B', reason: '"gemini-x" not in agy models' }]);
});

test('a preset model missing from its CLI list stops the run', () => {
  const agyLead = { ...manifest, presets: [{ name: 'Lead', command: 'agy --model gemini-z', maestro: true }] };
  assert.deepEqual(missingPrerequisites(agyLead, tools()), ['preset "Lead": model "gemini-z" is not in agy models']);
});

test('--roles-only needs only the maestri binary', () => {
  const only = tools({ onPath: (bin) => bin === 'maestri', codexModels: () => assert.fail('not probed') });
  assert.deepEqual(missingPrerequisites(manifest, only, { rolesOnly: true }), []);
  assert.deepEqual(missingPrerequisites(manifest, tools({ onPath: () => false }), { rolesOnly: true }),
    ['maestri is not on PATH']);
});

test('real PATH lookup finds a runnable file by name or path and rejects the rest', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'team-path-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  // Windows has no execute bit: a file is runnable there by its PATHEXT extension, so the rejected one has none.
  const runnable = path.join(dir, process.platform === 'win32' ? 'fake-cli.cmd' : 'fake-cli');
  fs.writeFileSync(runnable, '#!/bin/sh\n', { mode: 0o755 });
  fs.writeFileSync(path.join(dir, 'not-runnable'), 'x', { mode: 0o644 });
  const { onPath } = realTools({ env: { PATH: dir, PATHEXT: '.CMD;.EXE' } });
  assert.equal(onPath('fake-cli'), true);
  assert.equal(onPath(runnable), true);
  assert.equal(onPath('not-runnable'), false);
  assert.equal(onPath('absent'), false);
});

test('Codex older than 0.166 cannot pair --approve-for-me with --add-dir: that agent is unavailable (#6)', () => {
  const codex = { ...manifest, agents: [
    { name: 'A', command: 'codex --approve-for-me -m gpt-x --add-dir ../../..' },
    { name: 'F', command: 'codex --approve-for-me -m gpt-x' },
  ] };
  const at = (version) => resolveAgents(codex, tools({ codexVersion: () => `codex-cli ${version}\n` }));
  assert.deepEqual(at('0.164.0').unavailable, [{ name: 'A',
    reason: 'Codex 0.164.0 cannot combine --approve-for-me with --add-dir (needs 0.166.0 or later): update Codex' }]);
  assert.equal(at('0.164.0').models.get('F'), 'gpt-x');
  for (const version of ['0.166.0', '0.171.2', '1.0.0']) assert.deepEqual(at(version).unavailable, [], version);
  assert.deepEqual(resolveAgents(codex, tools()).unavailable, [], 'an unreadable version does not block');
});
