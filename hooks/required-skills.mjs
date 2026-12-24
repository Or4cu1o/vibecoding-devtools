// Denies an edit until the skills the `required-skills` rule demands for that file are loaded in the session.
// Claude Code only: its transcript records each skill load. Anything uncertain is allowed, as in every kit hook.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { isMain, respond } from './lib/io.mjs';

const INTERFACE = ['impeccable', 'hallmark'];
const CODE = ['ponytail'];
const MARKUP = /\.(?:html?|css|s[ac]ss|less|styl)$/i;
const COMPONENT = /\.(?:[jt]sx|vue|svelte|astro)$/i;
const TEST = /\.(?:test|spec)\.[jt]sx$/i;
const SOURCE = /\.(?:[cm]?[jt]s|py|go|rs|java|kts?|php|rb|swift|cs|fs|dart|c|cc|cpp|h|hpp|p[lm]|sh|bash|ps1|sql|ets|ipynb)$/i;
// The transcript is written asynchronously, so a skill loaded a moment ago may not be there yet.
const TRANSCRIPT_LAG_MS = 700;
const MARKER_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function skillsFor(file) {
  if (/(?:^|[\\/])DESIGN\.md$/i.test(file)) return INTERFACE;
  if (TEST.test(file)) return CODE;
  if (MARKUP.test(file) || COMPONENT.test(file)) return [...INTERFACE, ...CODE];
  return SOURCE.test(file) ? CODE : [];
}

const read = (file) => {
  try { return fs.readFileSync(file, 'utf8'); }
  catch { return null; }
};

const json = (file) => {
  try { return JSON.parse(read(file).replace(/^\uFEFF/, '')); }
  catch { return null; }
};

const inside = (directory, parent) => {
  const relative = path.relative(parent, directory);
  return !relative.startsWith('..') && !path.isAbsolute(relative);
};

// A skill that is not installed here cannot be loaded; the rule tells the agent to stop, and the hook does not trap it.
function installed(name, config, project) {
  const roots = [config, path.join(project, '.claude')];
  if (roots.some((root) => fs.existsSync(path.join(root, 'skills', name, 'SKILL.md')))) return true;
  const enabled = Object.assign({}, ...[path.join(config, 'settings.json'), path.join(roots[1], 'settings.json'),
    path.join(roots[1], 'settings.local.json')].map((file) => json(file)?.enabledPlugins));
  return Object.entries(json(path.join(config, 'plugins', 'installed_plugins.json'))?.plugins ?? {})
    .some(([id, installs]) => id.startsWith(`${name}@`) && enabled[id] !== false
      && [installs].flat().some((entry) => !entry?.projectPath || inside(project, entry.projectPath)));
}

// Loaded with the Skill tool, typed by the user as /name, or its SKILL.md read by an agent without the Skill tool.
// A call only counts with a result that is not an error, so a denied or failed load does not.
export function isLoaded(name, transcript) {
  const command = new RegExp(`^\\s*(?:<command-message>[^<]*</command-message>\\s*)?<command-name>/(?:[\\w-]+:)?${name}</command-name>`);
  const calls = new Set();
  for (const line of transcript.split('\n')) {
    if (!line.includes(name) && ![...calls].some((id) => line.includes(id))) continue;
    let entry;
    try { entry = JSON.parse(line); }
    catch { continue; }
    const content = entry?.message?.content;
    if (typeof content === 'string') {
      if (entry.type === 'user' && command.test(content)) return true;
      continue;
    }
    for (const block of Array.isArray(content) ? content : []) {
      if (block?.type === 'tool_use' && (block.name === 'Skill' ? block.input?.skill?.split(':').at(-1) === name
        : block.name === 'Read' && new RegExp(`[\\\\/]${name}[\\\\/]SKILL\\.md$`).test(block.input?.file_path))) calls.add(block.id);
      if (block?.type === 'tool_result' && calls.has(block.tool_use_id) && !block.is_error) return true;
    }
  }
  return false;
}

function remember(marker, names) {
  const directory = path.dirname(marker);
  try {
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(marker, names.join('\n'));
    for (const name of fs.readdirSync(directory)) {
      const file = path.join(directory, name);
      if (Date.now() - fs.statSync(file).mtimeMs > MARKER_AGE_MS) fs.rmSync(file, { force: true });
    }
  } catch { /* The marker only saves time. */ }
}

export async function checkRequiredSkills(input, { home = os.homedir(), env = process.env, wait = sleep } = {}) {
  const file = input?.tool_input?.file_path ?? input?.tool_input?.notebook_path;
  if (typeof file !== 'string' || typeof input.transcript_path !== 'string') return undefined;
  const project = env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const config = env.CLAUDE_CONFIG_DIR || path.join(home, '.claude');
  const required = skillsFor(file).filter((name) => installed(name, config, project));
  if (!required.length) return undefined;
  // A subagent has its own context, so what its parent loaded does not count.
  const transcript = input.agent_id && !input.transcript_path.includes(`agent-${input.agent_id}`)
    ? path.join(input.transcript_path.replace(/\.jsonl$/, ''), 'subagents', `agent-${input.agent_id}.jsonl`)
    : input.transcript_path;
  // Once loaded, a small marker spares reading a long transcript on every edit.
  const id = `${input.session_id}-${input.agent_id ?? 'main'}`.replace(/[^\w-]/g, '_');
  const marker = path.join(home, '.vibecoding-devtools', 'loaded-skills', id);
  const known = (read(marker) ?? '').split('\n');
  const pending = () => {
    const text = read(transcript);
    return text === null ? null : required.filter((name) => !known.includes(name) && !isLoaded(name, text));
  };
  if (required.every((name) => known.includes(name))) return undefined;
  let missing = pending();
  if (missing?.length) {
    await wait(TRANSCRIPT_LAG_MS);
    missing = pending();
  }
  if (!missing) return undefined;
  const loaded = [...new Set([...known, ...required.filter((name) => !missing.includes(name))])].filter(Boolean);
  if (loaded.length) remember(marker, loaded);
  if (!missing.length) return undefined;
  return `The required-skills rule: load ${missing.map((name) => `\`${name}\``).join(' and ')} before editing `
    + `${path.basename(file)}, with the Skill tool (or by reading its SKILL.md with Read), follow it, then repeat the `
    + 'edit. Do not write the file through the shell instead.';
}

async function main() {
  let reason;
  try {
    let text = '';
    for await (const chunk of process.stdin) text += chunk;
    reason = await checkRequiredSkills(JSON.parse(text));
  } catch { /* A hook must never deny because of its own failure. */ }
  return respond({ cli: 'claude' }, reason);
}

if (isMain(import.meta.url)) process.exitCode = await main();
