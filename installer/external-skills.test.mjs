import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { externalSkills, fetchSkills, locateSkills } from './external-skills.mjs';
import { main } from './test-cli-choice.mjs';
import { readState } from './state.mjs';

const kit = fileURLToPath(new URL('../', import.meta.url));
const git = (cwd, ...args) => {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args],
    { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};
const store = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

// A local repository stands in for the official one, so real git runs offline.
function environment(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vbd-skills-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const repository = path.join(root, 'repository');
  store(path.join(repository, 'skills/demo/SKILL.md'), 'one\n');
  store(path.join(repository, 'skills/demo/references/old.md'), 'old\n');
  store(path.join(repository, 'hooks/install.sh'), 'never copied\n');
  git(root, 'init', '--quiet', repository);
  git(repository, 'config', 'uploadpack.allowAnySHA1InWant', 'true');
  git(repository, 'config', 'uploadpack.allowFilter', 'true');
  const commit = () => {
    git(repository, 'add', '-A');
    git(repository, 'commit', '--quiet', '-m', 'x');
    return git(repository, 'rev-parse', 'HEAD');
  };
  const skill = (sha) => [{ name: 'demo', path: 'skills/demo', repository, commit: sha }];
  return { root, repository, commit, skill, cache: path.join(root, 'cache'), home: path.join(root, 'home') };
}

test('External skills are pinned to a full commit of an https repository, with a known license', () => {
  assert.deepEqual(externalSkills.map((s) => s.name), ['hallmark', 'ponytail', 'security-audit']);
  for (const skill of externalSkills) {
    assert.match(skill.commit, /^[0-9a-f]{40}$/);
    assert.match(skill.repository, /^https:\/\/github\.com\/[\w-]+\/[\w-]+\.git$/);
    assert.equal(skill.license, 'MIT');
    assert.equal(fs.existsSync(path.join(kit, 'skills', skill.name)), false);
  }
});

test('fetchSkills takes only the skill folder at the pinned commit and rejects a changed cache', (t) => {
  const env = environment(t);
  const skills = env.skill(env.commit());
  store(path.join(env.repository, 'skills/demo/SKILL.md'), 'moved on\n');
  env.commit();
  assert.deepEqual(locateSkills(env.cache, { skills }), { found: [], missing: skills });
  fetchSkills(env.cache, { skills });
  const [{ source }] = locateSkills(env.cache, { skills }).found;
  assert.equal(fs.readFileSync(path.join(source, 'SKILL.md'), 'utf8'), 'one\n');
  assert.equal(fs.existsSync(path.join(source, '../../hooks')), false);
  fetchSkills(env.cache, { skills });
  fs.writeFileSync(path.join(source, 'SKILL.md'), 'tampered\n');
  assert.throws(() => fetchSkills(env.cache, { skills }), /Invalid demo skill cache/);
});

test('Running inside a git hook never touches the repository of the user', (t) => {
  const env = environment(t);
  const skills = env.skill(env.commit());
  const victim = path.join(env.root, 'victim');
  git(env.root, 'init', '--quiet', victim);
  const config = fs.readFileSync(path.join(victim, '.git/config'), 'utf8');
  const before = process.env.GIT_DIR;
  process.env.GIT_DIR = path.join(victim, '.git');
  t.after(() => { if (before === undefined) delete process.env.GIT_DIR; else process.env.GIT_DIR = before; });
  fetchSkills(env.cache, { skills });
  assert.equal(fs.readFileSync(path.join(victim, '.git/config'), 'utf8'), config);
  assert.equal(locateSkills(env.cache, { skills }).found.length, 1);
});

test('A failed download leaves nothing that looks like a valid cache', (t) => {
  const env = environment(t);
  env.commit();
  const skills = env.skill('0'.repeat(40));
  assert.throws(() => fetchSkills(env.cache, { skills }), /Failed to fetch the demo skill/);
  assert.deepEqual(fs.readdirSync(env.cache), []);
  assert.equal(locateSkills(env.cache, { skills }).missing.length, 1);
});

test('Install, a new pin and uninstall track external skills on every CLI, and a dry-run downloads nothing', async (t) => {
  const env = environment(t);
  let skills = env.skill(env.commit());
  const output = [];
  const clis = ['claude', 'codex', 'agy'];
  const config = { home: env.home, cwd: env.root, kit, isTTY: false, out: (line) => output.push(line), err: (line) => output.push(line),
    detect: () => ({ node: { ok: true }, git: { ok: true }, gitleaks: { ok: true }, clis: clis.map((id) => ({ id, state: 'ok' })),
      project: { inRepository: false, stacks: [] } }),
    externalSkills: { locateSkills: (cache) => locateSkills(cache, { skills }), fetchSkills: (cache) => fetchSkills(cache, { skills }) } };
  const run = async (...argv) => {
    output.length = 0;
    assert.equal(await main(argv, config), 0, output.join('\n'));
    return output.join('\n');
  };
  const installed = (file) => ['.claude/skills', '.agents/skills', '.gemini/config/skills']
    .map((directory) => path.join(env.home, directory, 'demo', file)).map((f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null));
  const install = ['install', '--clis=claude,codex,agy', '--no-hooks'];
  assert.match(await run(...install, '--dry-run'), /Download the skills demo/);
  assert.equal(fs.existsSync(env.home), false);
  assert.match(await run(...install, '--yes'), /\[new\] skill demo in claude: 2 files/);
  assert.deepEqual(installed('SKILL.md'), ['one\n', 'one\n', 'one\n']);

  store(path.join(env.repository, 'skills/demo/SKILL.md'), 'two\n');
  fs.rmSync(path.join(env.repository, 'skills/demo/references'), { recursive: true });
  skills = env.skill(env.commit());
  // The new pin is not downloaded yet: the preview must not announce the installed skill as dropped.
  assert.doesNotMatch(await run('update', '--dry-run'), /\[remove\]/);
  await run('update', '--yes');
  assert.deepEqual(installed('SKILL.md'), ['two\n', 'two\n', 'two\n']);
  assert.deepEqual(installed('references/old.md'), [null, null, null]);

  await run('uninstall', '--yes');
  assert.deepEqual(installed('SKILL.md'), [null, null, null]);
  assert.deepEqual(readState({ home: env.home }).items, []);
});

test('A failed skill download applies nothing', async (t) => {
  const env = environment(t);
  const skills = env.skill('0'.repeat(40));
  const errors = [];
  assert.equal(await main(['install', '--clis=claude', '--yes'], { home: env.home, cwd: env.root, kit, isTTY: false, out: () => {},
    err: (line) => errors.push(line), detect: () => ({ node: { ok: true }, git: { ok: true }, gitleaks: { ok: true }, clis: [],
      project: { inRepository: false } }), apply: () => assert.fail('Nothing may be applied'),
    externalSkills: { locateSkills: () => ({ found: [], missing: skills }), fetchSkills: () => { throw new Error('offline'); } } }), 1);
  assert.match(errors.join('\n'), /offline/);
});
