import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { checkRequiredSkills, isLoaded, skillsFor } from './required-skills.mjs';

let calls = 0;
const line = (name, input, error = false) => {
  const id = `toolu_${++calls}`;
  return `${JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name, input }] } })}\n`
    + `${JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: error }] } })}\n`;
};
const typed = (content) => `${JSON.stringify({ type: 'user', message: { content } })}\n`;
const skill = (name) => line('Skill', { skill: name });

function setup(t, { plugin = true, skills = ['hallmark', 'ponytail'] } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'vbd-required-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(home, file)), { recursive: true });
    fs.writeFileSync(path.join(home, file), text);
    return path.join(home, file);
  };
  for (const name of skills) write(`.claude/skills/${name}/SKILL.md`, name);
  if (plugin) write('.claude/plugins/installed_plugins.json', JSON.stringify({ plugins: { 'impeccable@impeccable': [{ scope: 'user' }] } }));
  const transcript = write('session.jsonl', '\n');
  const check = (file, extra = {}, options = {}) => checkRequiredSkills({ session_id: 's1', cwd: home, transcript_path: transcript,
    tool_input: { file_path: path.join(home, 'app', file) }, ...extra }, { home, env: {}, wait: async () => {}, ...options });
  return { home, write, transcript, check, load: (...names) => fs.appendFileSync(transcript, names.map(skill).join('')) };
}

test('Interface files need the design skills, code needs ponytail and other files need nothing', () => {
  for (const file of ['a.tsx', 'a.vue', 'a.css', 'index.html', 'C:\\app\\A.SCSS']) {
    assert.deepEqual(skillsFor(file), ['impeccable', 'hallmark', 'ponytail'], file);
  }
  for (const file of ['a.ts', 'a.py', 'a.test.tsx', 'deploy.sh']) assert.deepEqual(skillsFor(file), ['ponytail'], file);
  assert.deepEqual(skillsFor('/repo/DESIGN.md'), ['impeccable', 'hallmark']);
  for (const file of ['README.md', 'package.json', 'logo.png']) assert.deepEqual(skillsFor(file), [], file);
});

test('An interface edit is denied until every skill is loaded, then allowed without reading the transcript again', async (t) => {
  const env = setup(t);
  assert.match(await env.check('page.tsx'), /load `impeccable` and `hallmark` and `ponytail` before editing page\.tsx/);
  env.load('impeccable:impeccable', 'ponytail');
  assert.match(await env.check('page.tsx'), /load `hallmark` before/);
  assert.equal(await env.check('server.ts'), undefined);
  env.load('hallmark');
  assert.equal(await env.check('page.tsx'), undefined);
  fs.writeFileSync(env.transcript, '\n');
  assert.equal(await env.check('page.tsx'), undefined);
  assert.match(await env.check('page.tsx', { session_id: 's2' }), /load `impeccable`/);
});

test('Loading counts through the Skill tool, a typed command or reading SKILL.md, never through mere mentions', () => {
  assert.ok(isLoaded('hallmark', skill('hallmark')));
  assert.ok(isLoaded('hallmark', skill('kit:hallmark')));
  assert.ok(isLoaded('hallmark', typed('<command-message>hallmark</command-message>\n<command-name>/hallmark</command-name>')));
  assert.ok(isLoaded('hallmark', line('Read', { file_path: 'C:\\Users\\a\\.claude\\skills\\hallmark\\SKILL.md' })));
  assert.ok(isLoaded('hallmark', line('Read', { file_path: '/root/.claude/skills/hallmark/SKILL.md' })));
  for (const text of [skill('hallmark-lite'), 'use hallmark', line('Skill', { skill: 'hallmark' }, true),
    typed('the file says <command-name>/hallmark</command-name>'), skill('hallmark').split('\n')[0], line('Write', { content: skill('hallmark') }),
    line('Read', { file_path: '/x/hallmark/references/gates.md' })]) assert.equal(isLoaded('hallmark', text), false, text);
});

test('Notebook edits count as code', async (t) => {
  const env = setup(t);
  assert.match(await env.check('', { tool_input: { notebook_path: path.join(env.home, 'a.ipynb') } }), /load `ponytail`/);
});

test('A skill that reaches the transcript late is seen on the second look', async (t) => {
  const env = setup(t);
  assert.equal(await env.check('server.ts', {}, { wait: async () => env.load('ponytail') }), undefined);
});

test('A subagent must load the skills itself', async (t) => {
  const env = setup(t);
  env.load('ponytail');
  const agent = { agent_id: 'a1' };
  assert.equal(await env.check('server.ts', agent), undefined, 'its transcript cannot be read, so the edit is allowed');
  const own = env.write('session/subagents/agent-a1.jsonl', '\n');
  assert.match(await env.check('server.ts', agent), /load `ponytail`/);
  fs.appendFileSync(own, skill('ponytail'));
  assert.equal(await env.check('server.ts', agent), undefined);
});

test('Skills that are not installed never trap the agent, and unusable input is allowed', async (t) => {
  const env = setup(t, { plugin: false, skills: [] });
  assert.equal(await env.check('page.tsx'), undefined);
  assert.equal(await checkRequiredSkills({ tool_input: {} }, { home: env.home, env: {} }), undefined);
  assert.equal(await env.check('page.tsx', { transcript_path: undefined }), undefined);
});

test('A plugin counts only where it is installed and enabled', async (t) => {
  const env = setup(t, { plugin: false, skills: [] });
  const plugins = (entry) => env.write('.claude/plugins/installed_plugins.json', JSON.stringify({ plugins: { 'impeccable@x': [entry] } }));
  plugins({ scope: 'project', projectPath: path.join(env.home, 'other') });
  assert.equal(await env.check('page.css'), undefined);
  plugins({ scope: 'project', projectPath: env.home });
  assert.match(await env.check('page.css'), /`impeccable`/);
  env.write('.claude/settings.json', JSON.stringify({ enabledPlugins: { 'impeccable@x': false } }));
  assert.equal(await env.check('page.css'), undefined);
});

test('The hook process denies with exit 2 and a reason, and survives invalid input', (t) => {
  const env = setup(t);
  const run = (input) => spawnSync(process.execPath, [fileURLToPath(new URL('./required-skills.mjs', import.meta.url))],
    { input, encoding: 'utf8', env: { ...process.env, HOME: env.home, USERPROFILE: env.home, CLAUDE_CONFIG_DIR: '' } });
  const denied = run(JSON.stringify({ session_id: 's', cwd: env.home, transcript_path: env.transcript, tool_input: { file_path: '/x/a.py' } }));
  assert.equal(denied.status, 2);
  assert.match(denied.stderr, /`ponytail`/);
  assert.equal(run('{').status, 0);
});
