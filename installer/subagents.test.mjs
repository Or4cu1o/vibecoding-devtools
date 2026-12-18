import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { subagentFiles } from './subagents.mjs';

const read = (file) => fs.readFileSync(new URL(`../team/${file}`, import.meta.url), 'utf8');
const team = JSON.parse(read('team.json'));
const files = subagentFiles({ subagents: JSON.parse(read('subagents.json')), team, read });

test('subagents speak of teammates by the names Claude Code knows, never by canvas codenames or commands', () => {
  assert.ok(files.length > 0);
  for (const { name, content } of files) {
    for (const agent of team.agents) assert.equal(content.includes(agent.name), false, `${name}: ${agent.name}`);
    assert.equal(content.includes('maestri'), false, name);
  }
});

test('a checkout with Windows line endings generates the same files', () => {
  const crlf = (file) => read(file).replace(/\r?\n/g, '\r\n');
  assert.deepEqual(subagentFiles({ subagents: JSON.parse(read('subagents.json')), team, read: crlf }), files);
});

test('reviewers cannot edit, and no subagent can ask the human', () => {
  const tools = (name) => files.find((f) => f.name === name).content.match(/^tools: (.*)$/m)[1].split(', ');
  for (const name of ['team-code-reviewer', 'team-appsec-auditor']) {
    assert.deepEqual(tools(name).filter((t) => ['Edit', 'Write', 'NotebookEdit', 'Agent'].includes(t)), [], name);
  }
  for (const { name } of files) assert.equal(tools(name).includes('AskUserQuestion'), false, name);
});
