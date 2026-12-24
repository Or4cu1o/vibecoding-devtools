import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFlags, choicesFromFlags, panel, confirmExecution, Cancellation } from './panel.mjs';

const detection = () => ({ clis: [{ id: 'claude', state: 'ok' }, { id: 'codex', state: 'off-path' }, { id: 'agy', state: 'missing' }], project: { inRepository: true, root: '/repository', stacks: ['typescript', 'react'] } });
const choices = (args, d = detection()) => choicesFromFlags(parseFlags(args), d);

test('Without the panel the CLIs must be named: installed is not the same as used; Maestri is opt-in', () => {
  assert.equal(parseFlags([]).command, 'install');
  assert.throws(() => choices([]), /Choose the CLIs you use with --clis \(installed: claude, codex\), for example --clis claude/);
  assert.deepEqual(choices(['--clis=claude,codex']), { clis: ['claude', 'codex'], scope: 'global', maestri: false, subagents: false, hooks: true, ecc: { clis: [], hooks: false, stacks: [] }, impeccable: { clis: ['claude', 'codex'], hooks: false } });
  assert.deepEqual(choices(['--clis=claude', '--impeccable=none']).impeccable.clis, []);
  assert.deepEqual(choices(['--clis=agy,agy', '--maestri']).clis, ['agy']);
  assert.equal(choices(['--clis=claude', '--maestri']).maestri, true);
  assert.deepEqual(choices(['--clis=none']).clis, []);
  assert.equal(parseFlags(['uninstall']).command, 'uninstall');
});

test('Flags accept separated or equals values and explicit third-party selections', () => {
  const r = choices(['--clis', 'codex', '--project', '--ecc', 'claude,codex', '--ecc-hooks', '--impeccable=agy', '--yes', '--json', '--dry-run', '--force']);
  assert.deepEqual(r, { clis: ['codex'], scope: 'project', root: '/repository', maestri: false, subagents: false, hooks: true,
    ecc: { clis: ['claude', 'codex'], hooks: true, stacks: ['typescript', 'react'] }, impeccable: { clis: ['agy'], hooks: false } });
  assert.deepEqual(choices(['--clis=none', '--scope=project', '--ecc-clis=codex', '--stacks=python']).ecc.stacks, ['python']);
  assert.deepEqual(choices(['--clis=none', '--scope=project', '--ecc=codex', '--ecc-stacks=']).ecc.stacks, []);
});

test('Invalid flags and inconsistent choices fail without opening the panel', () => {
  for (const args of [['--foo'], ['install', 'detect'], ['other'], ['--clis'], ['--clis=codex', '--cli=agy'], ['--project', '--scope=global']]) assert.throws(() => parseFlags(args));
  for (const args of [['--clis=other'], ['--scope=other'], ['--ecc-hooks'], ['--ecc=other'], ['--impeccable=other'], ['--ecc-stacks=python'], ['--project', '--ecc=codex', '--ecc-stacks=../outside']]) assert.throws(() => choices(['--clis=none', ...args]));
  assert.throws(() => choices(['--clis=none', '--project'], { clis: [], project: { inRepository: false } }), /git repository/);
  assert.throws(() => choices([], { clis: [{ id: 'codex', state: 'error' }], project: { inRepository: false } }), /installed: none/);
});

function fakePrompts(answers) {
  const calls = [];
  const prompts = { isCancel: (r) => typeof r === 'symbol' };
  for (const type of ['multiselect', 'select', 'confirm']) prompts[type] = async (options) => { calls.push({ type, ...options }); return answers.shift(); };
  return { prompts, calls };
}

test('Panel asks which CLIs the user uses, preselects none, and offers ECC and Impeccable only on those', async () => {
  const fake = fakePrompts([['claude', 'codex'], 'project', true, false, true, ['claude'], false, ['typescript'], ['codex'], false]);
  const r = await panel(detection(), fake);
  assert.deepEqual(r, choices(['--clis=claude,codex', '--project', '--maestri', '--ecc=claude', '--ecc-stacks=typescript', '--impeccable=codex']));
  assert.deepEqual(fake.calls.map((c) => c.type), ['multiselect', 'select', 'confirm', 'confirm', 'confirm', 'multiselect', 'confirm', 'multiselect', 'multiselect', 'confirm']);
  assert.deepEqual(fake.calls[0].initialValues, []);
  assert.match(fake.calls[0].message, /Which CLIs do you use\?/);
  assert.equal(fake.calls[1].initialValue, 'global');
  assert.match(fake.calls[3].message, /Claude Code subagents/);
  assert.equal(fake.calls[3].initialValue, false);
  assert.equal(fake.calls[4].initialValue, true);
  assert.equal(fake.calls[6].initialValue, false);
  assert.deepEqual(fake.calls[7].initialValues, ['typescript', 'react']);
  assert.equal(fake.calls[9].initialValue, false);
  assert.deepEqual(fake.calls[5].options.map((o) => o.value), ['claude', 'codex']);
  assert.deepEqual(fake.calls[8].options.map((o) => o.value), ['claude', 'codex']);
  const one = fakePrompts([['claude'], 'global', false, true, true, [], []]);
  assert.equal((await panel(detection(), one)).subagents, true);
  assert.deepEqual(one.calls[5].options.map((o) => o.value), ['claude']);
  assert.deepEqual(one.calls[6].options.map((o) => o.value), ['claude']);
});

test('Subagents need Claude Code; an update keeps the saved choice and drops it with Claude Code', () => {
  assert.equal(choices(['--clis=claude', '--subagents']).subagents, true);
  assert.throws(() => choices(['--clis=codex', '--subagents']), /--subagents requires claude/);
  const saved = { ...choices(['--clis=claude', '--subagents']) };
  const update = (args) => choicesFromFlags(parseFlags(['update', ...args]), detection(), saved).subagents;
  assert.deepEqual([update([]), update(['--no-subagents']), update(['--clis=codex'])], [true, false, false]);
});

test('ECC flags reject Antigravity while Impeccable still accepts it', () => {
  for (const flag of ['--ecc=agy', '--ecc-clis=agy', '--ecc=claude,agy']) {
    assert.throws(() => choices(['--clis=none', flag]), /Invalid ECC CLI/);
  }
  assert.deepEqual(choices(['--clis=none', '--impeccable=agy']).impeccable.clis, ['agy']);
});

test('Outside git the panel offers global scope and skips unselected ECC questions', async () => {
  const fake = fakePrompts([['codex'], 'global', false, true, [], []]);
  const r = await panel({ clis: [], project: { inRepository: false } }, fake);
  assert.deepEqual(fake.calls[1].options.map((o) => o.value), ['global']);
  assert.equal(fake.calls.length, 6);
  assert.equal(r.ecc.hooks, false);
  assert.equal(r.impeccable.hooks, false);
});

test('Impeccable hooks are opt-in and require a selected CLI', async () => {
  assert.equal(choices(['--clis=none', '--impeccable=codex']).impeccable.hooks, false);
  const flags = ['--clis=codex', '--impeccable=codex', '--impeccable-hooks'];
  assert.equal(choices(flags).impeccable.hooks, true);
  assert.equal(parseFlags(['--impeccable-hooks']).hasChoices, true);
  assert.throws(() => choices(['--clis=none', '--impeccable-hooks']), /requires --impeccable/);
  const fake = fakePrompts([['codex'], 'global', false, true, [], ['codex'], true]);
  assert.deepEqual(await panel(detection(), fake), choices(flags));
  assert.equal(fake.calls.at(-1).initialValue, false);
});

test('Kit hooks default to enabled and can be disabled through flags or the panel', async () => {
  assert.equal(choices(['--clis=codex']).hooks, true);
  assert.equal(choices(['--clis=codex', '--hooks']).hooks, true);
  assert.equal(choices(['--clis=codex', '--no-hooks']).hooks, false);
  assert.equal(parseFlags(['--hooks']).hasChoices, true);
  assert.throws(() => parseFlags(['--hooks', '--no-hooks']), /Use only/);
  const fake = fakePrompts([['codex'], 'global', false, false, [], []]);
  assert.equal((await panel(detection(), fake)).hooks, false);
});

test('Cancellation interrupts the panel and confirmation; confirmation defaults to no', async () => {
  const fake = fakePrompts([Symbol('cancel')]);
  await assert.rejects(panel(detection(), fake), Cancellation);
  assert.equal(fake.calls.length, 1);
  await assert.rejects(confirmExecution(fakePrompts([Symbol('cancel')])), Cancellation);
  const confirm = fakePrompts([false]);
  assert.equal(await confirmExecution(confirm), false);
  assert.equal(confirm.calls[0].initialValue, false);
});
