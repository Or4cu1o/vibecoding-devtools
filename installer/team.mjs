// Install the kit's Maestri team from team/team.json through the maestri CLI: roles, presets, agents, ropes, notes,
// portal and partitura. Maestri may run on another computer; this runs where the agent CLIs and `maestri` run.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { everywherePlugins, missingPrerequisites, modelChoices, modelOf, realTools, resolveAgents } from './team-checks.mjs';
import { readState } from './state.mjs';

// The CLIs the user chose in the kit install (an empty set for --clis none), or null when no choice was saved; then
// every CLI counts.
const chosenClis = (home) => {
  const clis = readState({ home }).choices?.clis;
  return Array.isArray(clis) ? new Set(clis) : null;
};

export const TEAM_HELP = `Usage: vibecoding-devtools team [--roles-only] [--update-roles] [--dry-run]
                         [--model <Agent>=<model id>]... [--skip-missing]
                         [--only <Agent>[,<Agent>...]]
Run inside a Maestri terminal in Maestro mode, on the machine where the agent CLIs run.
--roles-only    Create the team's missing global roles only
--update-roles  Also rewrite what differs from the kit: installed roles (restarts the agents that use them), the Maestro
                preset command and the agents' settings files
--dry-run       Print the full maestri commands without running them
--model A=ID    Launch agent A with model ID instead of its list in team.json (repeatable)
--skip-missing  Recruit the other agents when one has no model its CLI lists, or its CLI is missing; the partitura is
                then not saved, since the team is incomplete
--only A,B      Recruit only these agents, wired to you and to the team already on the canvas; no partitura is needed or
                saved. Run it again with other names when the work needs them
Without --roles-only it also writes the agents' settings files to ~/.vibecoding-devtools/team/, creates the Maestro
preset, recruits the agents, notes and portal you do not reach yet, wires them, and saves the global partitura unless
one with its name exists.
Each agent runs the first model of its team.json list that its CLI lists (agy models, codex debug models). Before any
change, also with --dry-run, it checks read-only the CLIs, those models and ECC in Claude Code; missing items or
conflicts stop the run with exit 1. If a run fails midway, run the same command again: it
skips what exists and finishes the rest.`;

const FLAGS = ['--roles-only', '--update-roles', '--dry-run', '--skip-missing'];

const plain = (name) => name.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// The agents named in --only, as the manifest spells them; accents and case may be left out. Throws on an unknown name.
export function onlyAgents(manifest, names) {
  const found = names.map((name) => manifest.agents.find((a) => plain(a.name) === plain(name))?.name);
  const unknown = names.filter((_, i) => !found[i]);
  if (unknown.length) {
    throw new Error(`--only: no agent named ${unknown.map((n) => `"${n.trim()}"`).join(', ')}. `
      + `The team has ${manifest.agents.map((a) => a.name).join(', ')}.`);
  }
  return new Set(found);
}

// argv to options; `--model A=ID` and `--model=A=ID` repeat. Returns { error } on a malformed argument.
export function parseTeamArgs(argv) {
  const overrides = new Map();
  let only = null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (FLAGS.includes(arg)) continue;
    if (arg === '--only' || arg.startsWith('--only=')) {
      const names = (arg === '--only' ? argv[++i] ?? '' : arg.slice('--only='.length)).split(',').filter((n) => n.trim());
      if (!names.length || names[0].startsWith('--')) return { error: '--only needs agent names: --only <Agent>[,<Agent>...]' };
      only = [...(only ?? []), ...names];
      continue;
    }
    const value = arg === '--model' ? argv[++i] : arg.startsWith('--model=') ? arg.slice('--model='.length) : null;
    if (value === null) return { error: `Unknown argument: ${arg}` };
    // Model ids are plain tokens; anything else would end up inside a shell command.
    const match = /^([^=]+)=([\w.:/@-]+)$/.exec(value ?? '');
    if (!match) return { error: `--model needs <Agent>=<model id>, got: ${value ?? '(nothing)'}` };
    overrides.set(match[1], match[2]);
  }
  return { rolesOnly: argv.includes('--roles-only'), updateRoles: argv.includes('--update-roles'),
    dryRun: argv.includes('--dry-run'), skipMissing: argv.includes('--skip-missing'), overrides, only };
}

// `- "Name"` entries of `maestri role|preset|partitura list`.
export const listedNames = (output) => [...output.matchAll(/^\s*- "([^"]+)"/gm)].map((m) => m[1]);

// Top-level sections of `maestri list` (what the caller reaches); nested `⎿` lines belong to other agents' trees.
export function canvasEntries(output) {
  const found = { agents: new Map(), notes: new Set(), portals: new Set(), ficharios: new Set() };
  let section = null;
  for (const line of output.split('\n')) {
    if (/^\S/.test(line)) section = /^Connected (agents|notes|portals)/.exec(line)?.[1] ?? null;
    else if (section && !line.trimStart().startsWith('⎿')) {
      const fichario = /^\s*fichário "([^"]+)":/.exec(line);
      const entry = /^\s*- name: "([^"]+)"(?:, role: "([^"]+)")?/.exec(line);
      if (fichario) found.ficharios.add(fichario[1]);
      else if (entry && section === 'agents') found.agents.set(entry[1], entry[2] ?? null);
      else if (entry) found[section].add(entry[1]);
    }
  }
  return found;
}

// The caller's own name and role, from the `You:` section of `maestri list`.
export const callerOf = (output) => {
  const [, name, role] = /^\s*- name: "([^"]+)"(?:, role: "([^"]+)")?/m.exec(output.split('\n\n')[0]) ?? [];
  return name ? { name, role: role ?? null } : null;
};

export const roleText = (role, protocol) => `${role.trimEnd()}\n\n${protocol.trimEnd()}`;

// `maestri preset show` prints `Command: ...` and `Maestro: on|off`.
export const presetShown = (output) => ({
  command: output.match(/^Command: (.*)$/m)?.[1]?.trim(),
  maestro: /^Maestro: on$/m.test(output),
});

// maestri decodes \n and \\ in note content; keep backslashes literal.
const noteText = (text) => text.trimEnd().replaceAll('\\', '\\\\');

// Session settings live in a stable file under the home folder, not in the kit's (npx cache) folder.
export const settingsPath = (home, file) => path.join(home, '.vibecoding-devtools', 'team', path.basename(file));

// Where an agent's settings go: an agent with a `plugins` list gets a file of its own, named after its role file.
const agentSettingsPath = (home, agent) => settingsPath(home,
  agent.plugins ? `${path.basename(agent.roleFile, '.md')}.json` : agent.settingsFile);

// The agent's session settings. A `plugins` list keeps only those plugins among the ones that load in every project:
// the others cost context in each session and their hooks cost turns.
function agentSettings(agent, read, everywhere) {
  const settings = JSON.parse(read(agent.settingsFile));
  if (!agent.plugins) return settings;
  return { ...settings, enabledPlugins: Object.fromEntries(everywhere.map((id) => [id, agent.plugins.includes(id)])) };
}

// One shell argument that POSIX shells and PowerShell read the same way.
function shellArgument(value) {
  if (/["`$]/.test(value)) throw new Error(`The path ${value} has a character the agent command cannot quote.`);
  return /^[\w./\\:@-]+$/.test(value) ? value : `"${value}"`;
}

// The command with its model (the resolved one, else the first choice) and its settings path filled in.
function agentCommand(agent, home, model = modelChoices(agent)[0]) {
  let command = agent.command;
  if (command.includes('{model}')) command = command.replace('{model}', () => model);
  else if (model && modelOf(command) !== model) {
    command = command.replace(/((?:^|\s)(?:--model|-m)[ =])\S+/, (_, flag) => `${flag}${model}`);
  }
  if (!agent.settingsFile) return command;
  return command.replace('{settings}', () => shellArgument(agentSettingsPath(home, agent)));
}

// Files the team needs on the machine that runs the agents: [{ path, content }]. `everywhere` lists the Claude Code
// plugins that load in every project; `skip` names the agents left out, and `only` the ones this run is about.
export const teamFiles = (manifest, read, home, { everywhere = [], skip = new Set(), only = null } = {}) => manifest.agents
  .filter((a) => a.settingsFile && !skip.has(a.name) && (!only || only.has(a.name))).map((a) => ({
    path: agentSettingsPath(home, a),
    content: `${JSON.stringify(agentSettings(a, read, everywhere), null, 2)}\n`,
  }));

// Whether an installed settings file differs from the kit's beyond its plugin list, which follows the plugins installed
// on this machine: a plugin added since the last run is no reason to stop.
function settingsDiffer(found, content) {
  const withoutPlugins = (text) => JSON.stringify({ ...JSON.parse(text), enabledPlugins: undefined });
  try {
    return withoutPlugins(found) !== withoutPlugins(content);
  } catch {
    return true;
  }
}

// Presets of the agents this run is about: all, or those named in --only.
const presetsFor = (manifest, only) => manifest.presets
  .filter((p) => !only || manifest.agents.some((a) => a.preset === p.name && only.has(a.name)));

const presetDiffers = (found, preset) => found.command !== preset.command || found.maestro !== Boolean(preset.maestro);

const kitRoles = (manifest, read, only) => {
  const protocol = read(manifest.protocol);
  return manifest.agents.filter((a) => !only || only.has(a.name)).map(({ role, roleFile }) => ({ role, text: roleText(read(roleFile), protocol) }));
};

// Everything that would make the run touch something that is not the kit's: checked before any change.
export function teamConflicts(manifest, read, existing, options = {}) {
  const { rolesOnly = false, updateRoles = false, home = os.homedir() } = options;
  const conflicts = [];
  for (const { role, text } of kitRoles(manifest, read, options.only)) {
    if (existing.roles.has(role) && existing.roles.get(role) !== text && !updateRoles) {
      conflicts.push(`role "${role}" exists with other text; rerun with --update-roles to replace it`);
    }
  }
  if (rolesOnly) return conflicts;
  for (const preset of presetsFor(manifest, options.only)) {
    const found = existing.presets.get(preset.name);
    if (found && presetDiffers(found, preset) && !updateRoles) {
      conflicts.push(`preset "${preset.name}" exists with another command or Maestro setting; `
        + 'rerun with --update-roles to replace it');
    }
  }
  for (const { path: file, content } of teamFiles(manifest, read, home, options)) {
    if (existing.files.has(file) && settingsDiffer(existing.files.get(file), content) && !updateRoles) {
      conflicts.push(`settings file ${file} exists with other content; rerun with --update-roles to replace it`);
    }
  }
  const { agents, notes, portals, ficharios } = existing.canvas;
  const kinds = { agent: agents, note: notes, portal: portals, fichário: ficharios };
  const misused = (name, kind) => Object.entries(kinds).find(([k, set]) => k !== kind && set.has(name))?.[0];
  for (const agent of manifest.agents) {
    if (agents.has(agent.name) && agents.get(agent.name) !== agent.role) {
      conflicts.push(`agent "${agent.name}" exists with role "${agents.get(agent.name)}", not "${agent.role}"`);
    }
  }
  const named = [...manifest.agents.map((a) => [a.name, 'agent']), ...manifest.notes.map((n) => [n.name, 'note']),
    ...manifest.fichario.pages.map((n) => [n.name, 'note']), [manifest.fichario.name, 'fichário'],
    ...manifest.portals.map((x) => [x.name, 'portal'])];
  for (const [name, kind] of named) {
    const other = misused(name, kind);
    if (other) conflicts.push(`${other} "${name}" you reach has a name the kit needs for its ${kind}`);
  }
  return conflicts;
}

// Pure plan: maestri argument lists, skipping what already exists.
export function teamCommands(manifest, read, existing, options = {}) {
  const { rolesOnly = false, updateRoles = false, home = os.homedir(), models = new Map(), skip = new Set(), only = null } = options;
  const commands = [];
  for (const { role, text } of kitRoles(manifest, read, options.only)) {
    if (!existing.roles.has(role)) commands.push(['role', 'create', role, text, '--scope', 'global']);
    else if (updateRoles && existing.roles.get(role) !== text) commands.push(['role', 'write', role, text]);
  }
  if (rolesOnly) return commands;

  for (const preset of presetsFor(manifest, options.only)) {
    const found = existing.presets.get(preset.name);
    const maestro = preset.maestro ? 'on' : 'off';
    const settings = ['--command', preset.command, '--maestro', maestro];
    if (!found) commands.push(['preset', 'create', preset.name, ...settings, '--quick-start', 'off']);
    else if (updateRoles && presetDiffers(found, preset)) commands.push(['preset', 'set', preset.name, ...settings]);
  }
  // Agents left out (--skip-missing) get no recruit and no rope.
  const here = (name) => !skip.has(name);
  for (const agent of manifest.agents.filter((a) => !existing.canvas.agents.has(a.name) && here(a.name))) {
    const launch = agent.preset ? ['--preset', agent.preset]
      : ['--command', agentCommand(agent, home, models.get(agent.name))];
    commands.push(['recruit', agent.name, '--role', agent.role, '--color', agent.color, '--icon', agent.icon, ...launch]);
  }
  const others = manifest.agents.map((a) => a.name).filter((n) => n !== manifest.maestro);
  for (const [a, b] of [...others.map((n) => [manifest.maestro, n]), ...manifest.peers]) {
    if (here(a) && here(b)) commands.push(['connect', a, b]);
  }
  // With --only, a note, page or portal whose agents are all absent would hang loose on the canvas.
  for (const note of manifest.notes.filter((n) => n.connect.some(here))) {
    if (!existing.canvas.notes.has(note.name)) commands.push(['note', 'create', noteText(read(note.file)), '--name', note.name, '--color', note.color]);
    for (const agent of note.connect.filter(here)) commands.push(['connect', note.name, agent]);
  }
  const pages = manifest.fichario.connect.some(here) ? manifest.fichario.pages : [];
  for (const page of pages.filter((p) => !existing.canvas.notes.has(p.name))) {
    commands.push(['note', 'create', noteText(read(page.file)), '--name', page.name, '--stack', manifest.fichario.name]);
  }
  for (const agent of manifest.fichario.connect.filter(here)) commands.push(['connect', manifest.fichario.name, agent]);
  for (const portal of manifest.portals.filter((p) => p.connect.some(here))) {
    if (!existing.canvas.portals.has(portal.name)) commands.push(['portal', 'create', portal.url, portal.name]);
    for (const agent of portal.connect.filter(here)) commands.push(['connect', agent, portal.name]);
  }
  const { partitura } = manifest;
  if (!existing.partituras.has(partitura.name) && !skip.size && !only) {
    commands.push(['partitura', 'create', partitura.name, ...manifest.agents.map((a) => a.name), '--without-me',
      '--scope', 'global', '--commands', 'on', '--note-text', 'on', '--chat-history', 'off',
      '--description', partitura.description, '--icon', partitura.icon, '--color', partitura.color]);
  }
  return commands;
}

// Settings files to write: the ones missing, and with --update-roles the ones that differ. Never with --roles-only.
export function teamFileWrites(manifest, read, existing, options = {}) {
  const { rolesOnly = false, updateRoles = false, home = os.homedir() } = options;
  if (rolesOnly) return [];
  return teamFiles(manifest, read, home, options).filter(({ path: file, content }) => !existing.files.has(file)
    || (updateRoles && existing.files.get(file) !== content));
}

const quoted = (a) => (/^[\w./#@:-]+$/.test(a) ? a : JSON.stringify(a));
const shown = (args, full) => `maestri ${args.map((a) => quoted(full || a.length <= 60 ? a : `${a.slice(0, 57)}...`)).join(' ')}`;

const readIfExists = (file) => {
  try {
    return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  } catch (e) {
    if (e.code === 'ENOENT') return undefined;
    throw e;
  }
};

const writeTeamFile = ({ path: file, content }) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};

// Everything read-only: prerequisites, then what Maestri and the home folder hold now. Throws before any change.
function planInstall({ manifest, read, run, bin, home, tools, options, out }) {
  if (options.only) options.only = onlyAgents(manifest, options.only);
  const wanted = manifest.agents.filter((a) => !options.only || options.only.has(a.name));
  const left = new Set(manifest.agents.filter((a) => !wanted.includes(a)).map((a) => a.name));
  const asked = { ...manifest, agents: wanted, presets: presetsFor(manifest, options.only) };
  const missing = missingPrerequisites(asked, tools,
    { maestri: bin, rolesOnly: options.rolesOnly, overrides: options.overrides });
  const resolved = options.rolesOnly ? { models: new Map(), unavailable: [] }
    : resolveAgents(asked, tools, { overrides: options.overrides, chosen: chosenClis(home) });
  const reasons = (unavailable) => unavailable.map(({ name, reason }) => `${name}: ${reason}`);
  const noModel = (lines) => `Agents with no model to run:\n- ${lines.join('\n- ')}\nPick one with --model `
    + '<Agent>=<model id> (see agy models or codex debug models), or rerun with --skip-missing to recruit the others.';
  if (missing.length) {
    const lines = options.skipMissing ? [] : reasons(resolved.unavailable);
    throw new Error(`Nothing changed. Missing prerequisites:\n- ${missing.join('\n- ')}`
      + (lines.length ? `\n${noModel(lines)}` : ''));
  }
  const list = run(bin, ['list']);
  if (!/maestro: true/.test(list.split('\n\n')[0])) throw new Error('Run this from a Maestri terminal in Maestro mode.');
  const canvas = canvasEntries(list);
  // The caller may be the team's own Maestro, which `maestri list` does not show among the connected agents.
  const caller = callerOf(list);
  if (manifest.agents.some((a) => a.name === caller?.name)) canvas.agents.set(caller.name, caller.role);
  const roleNames = new Set(listedNames(run(bin, ['role', 'list'])));
  const presetNames = new Set(listedNames(run(bin, ['preset', 'list'])));
  if (!options.rolesOnly && wanted.some((a) => a.plugins)) options.everywhere = everywherePlugins(tools.claudePlugins());
  const files = teamFiles(manifest, read, home, options).map((f) => [f.path, readIfExists(f.path)])
    .filter(([, text]) => text !== undefined);
  const existing = {
    roles: new Map(manifest.agents.filter((a) => roleNames.has(a.role))
      .map((a) => [a.role, run(bin, ['role', 'show', a.role]).replace(/^Role: [^\n]*\n\n/, '').trimEnd()])),
    presets: new Map(manifest.presets.filter((p) => presetNames.has(p.name))
      .map((p) => [p.name, presetShown(run(bin, ['preset', 'show', p.name]))])),
    files: new Map(files),
    canvas,
    partituras: new Set(listedNames(run(bin, ['partitura', 'list']))),
  };
  if (!options.rolesOnly) {
    // Only agents still to recruit need a model: the ones on the canvas keep the command they were launched with.
    const recruit = (name) => !existing.canvas.agents.has(name);
    const unavailable = resolved.unavailable.filter((u) => recruit(u.name));
    const lines = reasons(unavailable);
    if (lines.length && !options.skipMissing) throw new Error(`Nothing changed. ${noModel(lines)}`);
    for (const agent of wanted.filter((a) => recruit(a.name) && resolved.models.has(a.name))) {
      const [first] = modelChoices(agent);
      const model = resolved.models.get(agent.name);
      if (model !== first) out(`${agent.name} runs ${model} (first choice ${first}).`);
    }
    if (lines.length) out(`Left out (--skip-missing), so the partitura is not saved:\n- ${lines.join('\n- ')}`);
    Object.assign(options, { models: resolved.models, skip: new Set([...unavailable.map((u) => u.name), ...[...left].filter(recruit)]) });
  }
  const conflicts = teamConflicts(manifest, read, existing, options);
  if (conflicts.length) throw new Error(`Nothing changed. Conflicts:\n- ${conflicts.join('\n- ')}`);
  return [
    ...teamFileWrites(manifest, read, existing, options).map((file) => {
      const text = `${existing.files.has(file.path) ? 'replace' : 'write'} ${file.path}`;
      return { full: text, brief: text, go: () => writeTeamFile(file) };
    }),
    ...teamCommands(manifest, read, existing, options)
      .map((args) => ({ full: shown(args, true), brief: shown(args, false), go: () => run(bin, args) })),
  ];
}

export async function teamMain(argv, { kit = fileURLToPath(new URL('../', import.meta.url)), out = console.log,
  err = console.error, env = process.env, home = os.homedir(), tools = realTools({ env }),
  run = (bin, args) => execFileSync(bin, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }) } = {}) {
  if (argv.includes('--help')) { out(TEAM_HELP); return 0; }
  const parsed = parseTeamArgs(argv);
  if (parsed.error) { err(`${parsed.error}\n${TEAM_HELP}`); return 2; }
  const { dryRun, ...flags } = parsed;
  const options = { ...flags, home };
  const dir = path.join(kit, 'team');
  const read = (file) => fs.readFileSync(path.join(dir, file), 'utf8');
  const bin = env.MAESTRI_CLI || 'maestri';
  let steps;
  try {
    steps = planInstall({ manifest: JSON.parse(read('team.json')), read, run, bin, home, tools, options, out });
  } catch (e) {
    err(e.stderr?.toString().trim() || e.message);
    return 1;
  }
  out('Prerequisites found.');
  if (!steps.length) out('The team is already installed as the kit defines it.');
  for (const [index, step] of steps.entries()) {
    out(dryRun ? step.full : step.brief);
    if (dryRun) continue;
    try {
      step.go();
    } catch (e) {
      err(e.stderr?.toString().trim() || e.message);
      err(`Stopped at step ${index + 1} of ${steps.length} (${index} done). Run the same command again to resume: `
        + 'it skips what exists and finishes the rest.');
      return 1;
    }
  }
  if (!options.rolesOnly && !dryRun) {
    out('Next: answer each new agent\'s startup prompts as the maestri-agent-cli skill describes, sign in to Gemini '
      + 'in the portal, and run the check in team/README.md (Check section).');
  }
  return 0;
}
