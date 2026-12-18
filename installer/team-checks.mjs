// Read-only prerequisites of the team install: the CLIs, the model each agent can run, and ECC in Claude Code.
// Everything that touches the machine goes through `tools`, so tests inject fakes instead of running real CLIs.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { findIn, pathDirectories } from './detect.mjs';

const binaryOf = (command) => command.trim().split(/\s+/)[0];
export const modelOf = (command) => command.match(/(?:^|\s)(?:--model|-m)[ =](\S+)/)?.[1];

// The models an agent may run, in order of preference: its `models` list (the command holds `{model}`), or the one
// model its command names.
export const modelChoices = (agent) => agent.models ?? [modelOf(agent.command)].filter(Boolean);

// Model ids a CLI lists: `codex debug models` prints JSON with `slug`; `agy models` prints `<id>\t<name>` lines.
const MODEL_LISTS = {
  codex: { source: 'codex debug models', read: (tools) => JSON.parse(tools.codexModels()).models.map((m) => m.slug) },
  agy: { source: 'agy models', read: (tools) => tools.agyModels().split('\n').filter((l) => l.includes('\t'))
    .map((l) => l.split(/\s+/)[0]) },
};

const attempt = (what, fn) => {
  try {
    return { value: fn() };
  } catch (e) {
    return { problem: `could not run ${what}: ${(e.stderr?.toString().trim() || e.message).split('\n')[0]}` };
  }
};

// Codex before 0.166 exits at start when --approve-for-me meets --add-dir: "the effective permissions do not allow
// additional writable roots" (seen on 0.164; the pair works from 0.166, the first version verified with it).
const CODEX_ADD_DIR_MIN = [0, 166, 0];
const versionOf = (text) => text?.match(/(\d+)\.(\d+)\.(\d+)/)?.slice(1).map(Number);
const older = (a, b) => {
  const i = a.findIndex((n, j) => n !== b[j]);
  return i >= 0 && a[i] < b[i];
};
const pairsAddDir = (command) => /(?:^|\s)--approve-for-me(?:\s|$)/.test(command) && /(?:^|\s)--add-dir[ =]/.test(command);
const codexTooOld = (agent, tools) => {
  if (!pairsAddDir(agent.command)) return null;
  const found = versionOf(attempt('codex --version', () => tools.codexVersion?.()).value);
  if (!found || !older(found, CODEX_ADD_DIR_MIN)) return null;
  return `Codex ${found.join('.')} cannot combine --approve-for-me with --add-dir `
    + `(needs ${CODEX_ADD_DIR_MIN.join('.')} or later): update Codex`;
};

const catalog = (catalogs, bin, tools) => {
  if (!catalogs.has(bin)) {
    const { source, read } = MODEL_LISTS[bin];
    catalogs.set(bin, attempt(source, () => new Set(read(tools))));
  }
  return catalogs.get(bin);
};

// The plugins in the output of `claude plugin list --json`; throws when it is not the expected list.
const pluginList = (json) => {
  const list = JSON.parse(json);
  if (!Array.isArray(list)) throw new Error('unexpected output, not a list of plugins');
  return list.filter((p) => typeof p?.id === 'string');
};

// Ids of the Claude Code plugins that load in every project: installed for the user or synced from the claude.ai
// account. Plugins a project enables for itself stay its choice, and the built-in ones belong to the CLI.
export const everywherePlugins = (json) => [...new Set(pluginList(json)
  .filter((p) => p.enabled && ['user', 'synced'].includes(p.scope) && !p.id.endsWith('@builtin')).map((p) => p.id))].sort();

// What stops the whole run, all together; an empty list means it may start: the maestri binary, the presets' CLIs and
// models, `--model` overrides for unknown agents, and ECC when Claude Code runs. Agents are checked by resolveAgents.
// `rolesOnly` creates roles and launches nothing, so it needs only the maestri binary.
export function missingPrerequisites(manifest, tools, { maestri = 'maestri', rolesOnly = false,
  overrides = new Map() } = {}) {
  const presets = rolesOnly ? [] : manifest.presets;
  const agentBins = rolesOnly ? [] : manifest.agents.filter((a) => a.command).map((a) => binaryOf(a.command));
  const bins = [...new Set([maestri, ...presets.map((p) => binaryOf(p.command))])];
  const absent = new Set(bins.filter((bin) => !tools.onPath(bin)));
  const problems = [...absent].map((bin) => `${bin} is not on PATH`);

  const catalogs = new Map();
  for (const preset of presets) {
    const bin = binaryOf(preset.command);
    const model = modelOf(preset.command);
    if (absent.has(bin) || !model || !MODEL_LISTS[bin]) continue;
    const { value, problem } = catalog(catalogs, bin, tools);
    if (problem) {
      if (!problems.includes(problem)) problems.push(problem);
    } else if (!value.has(model)) problems.push(`preset "${preset.name}": model "${model}" is not in ${MODEL_LISTS[bin].source}`);
  }
  for (const name of rolesOnly ? [] : overrides.keys()) {
    if (!manifest.agents.some((a) => a.name === name && a.command)) {
      problems.push(`--model ${name}=...: no agent named "${name}" has its own launch command`);
    }
  }

  const claudeRuns = [...bins, ...agentBins].includes('claude');
  if (claudeRuns && !absent.has('claude') && tools.onPath('claude')) {
    const { value, problem } = attempt('claude plugin list --json', () => pluginList(tools.claudePlugins()));
    if (problem) problems.push(problem);
    else if (!value.some((p) => p.id.startsWith('ecc@'))) {
      problems.push('ECC is not installed in Claude Code (claude plugin list shows no ecc@): '
        + 'the Team Maestro role uses /ecc:plan');
    }
  }
  return problems;
}

// The model each agent with its own command runs: the `--model` override, else the first of its choices that its CLI
// lists (a CLI without a model list, such as Claude Code, takes the first). Agents whose CLI is missing, or with no
// listed choice, go to `unavailable` with the reason.
// `chosen`, when given, is the set of CLIs the user picked in the kit install: an agent on another CLI is left out,
// since an installed CLI may have no account behind it.
export function resolveAgents(manifest, tools, { overrides = new Map(), chosen = null } = {}) {
  const models = new Map();
  const unavailable = [];
  const catalogs = new Map();
  for (const agent of manifest.agents.filter((a) => a.command)) {
    const bin = binaryOf(agent.command);
    if (chosen && !chosen.has(bin)) {
      unavailable.push({ name: agent.name,
        reason: `${bin} was not chosen in the kit install (--clis ${[...chosen].join(',') || 'none'})` });
      continue;
    }
    if (!tools.onPath(bin)) { unavailable.push({ name: agent.name, reason: `${bin} is not on PATH` }); continue; }
    const tooOld = bin === 'codex' && codexTooOld(agent, tools);
    if (tooOld) { unavailable.push({ name: agent.name, reason: tooOld }); continue; }
    const choices = overrides.has(agent.name) ? [overrides.get(agent.name)] : modelChoices(agent);
    if (!choices.length) continue;
    if (!MODEL_LISTS[bin]) { models.set(agent.name, choices[0]); continue; }
    const { value, problem } = catalog(catalogs, bin, tools);
    const found = problem ? undefined : choices.find((model) => value.has(model));
    if (found) models.set(agent.name, found);
    else {
      unavailable.push({ name: agent.name, reason: problem
        ?? `${choices.map((m) => `"${m}"`).join(', ')} not in ${MODEL_LISTS[bin].source}` });
    }
  }
  return { models, unavailable };
}

// A path as given, or a name found on PATH (PATHEXT on Windows).
function onPath(bin, env, platform) {
  if (/[\\/]/.test(bin)) return fs.existsSync(bin);
  try {
    return Boolean(findIn(bin, pathDirectories(env), { env, platform }));
  } catch {
    return false;
  }
}

const BIG_OUTPUT = 64 * 1024 * 1024;
const runCli = (bin, args) => execFileSync(bin, args,
  { encoding: 'utf8', maxBuffer: BIG_OUTPUT, stdio: ['ignore', 'pipe', 'pipe'] });

export const realTools = ({ env = process.env, platform = process.platform } = {}) => ({
  onPath: (bin) => onPath(bin, env, platform),
  codexModels: () => runCli('codex', ['debug', 'models']),
  codexVersion: () => runCli('codex', ['--version']),
  agyModels: () => runCli('agy', ['models']),
  claudePlugins: () => runCli('claude', ['plugin', 'list', '--json']),
});
