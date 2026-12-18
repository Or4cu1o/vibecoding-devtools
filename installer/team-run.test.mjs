// teamMain end to end against a stateful fake `maestri`, fake CLI probes and a temporary home folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { teamMain } from './team.mjs';

const kit = fileURLToPath(new URL('../', import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(kit, 'team', 'team.json'), 'utf8'));
const READS = new Set(['list', 'role list', 'role show', 'preset list', 'preset show', 'partitura list']);
const isRead = (args) => READS.has(args.slice(0, 2).join(' ')) || READS.has(args[0]);
const flag = (args, name) => args[args.indexOf(name) + 1];

// Keeps what Maestri would keep; `failOn` makes one matching command fail once, like a recruit that errors midway.
function fakeMaestri({ failOn } = {}) {
  const s = { roles: new Map(), presets: new Map(), agents: new Map(), notes: new Set(), portals: new Set(),
    ficharios: new Set(), partituras: new Set(), ropes: new Set(), calls: [], created: [] };
  let pending = failOn;
  const created = (key) => s.created.push(key);
  const commands = {
    list: () => ['You:', '  - name: "Me", role: "Maestro", maestro: true', '', 'Connected agents:',
      ...[...s.agents].map(([n, r]) => `  - name: "${n}", role: "${r}"`), '', 'Connected portals (use x):',
      ...[...s.portals].map((n) => `  - name: "${n}" - url: https://x`), '', 'Connected notes (use y):',
      ...[...s.ficharios].map((n) => `  fichário "${n}":`), ...[...s.notes].map((n) => `  - name: "${n}"`)].join('\n'),
    'role list': () => [...s.roles.keys()].map((n) => `  - "${n}" — x`).join('\n'),
    'role show': ([, , name]) => `Role: ${name}\n\n${s.roles.get(name)}`,
    'role create': ([, , name, text]) => { s.roles.set(name, text); created(`role:${name}`); },
    'role write': ([, , name, text]) => { s.roles.set(name, text); },
    'preset list': () => [...s.presets.keys()].map((n) => `  - "${n}"`).join('\n'),
    'preset show': ([, , name]) => {
      const { command, maestro } = s.presets.get(name);
      return `Preset: ${name}\nCommand: ${command}\nMaestro: ${maestro}\n`;
    },
    'preset create': (a) => {
      s.presets.set(a[2], { command: flag(a, '--command'), maestro: flag(a, '--maestro') });
      created(`preset:${a[2]}`);
    },
    recruit: ([, name, , role]) => { s.agents.set(name, role); created(`agent:${name}`); },
    connect: ([, a, b]) => {
      const key = [a, b].sort().join('|');
      if (s.ropes.has(key)) return 'already connected';
      s.ropes.add(key);
      return 'connected';
    },
    'note create': (a) => {
      s.notes.add(flag(a, '--name'));
      if (a.includes('--stack')) s.ficharios.add(flag(a, '--stack'));
      created(`note:${flag(a, '--name')}`);
    },
    'portal create': ([, , , name]) => { s.portals.add(name); created(`portal:${name}`); },
    'partitura list': () => [...s.partituras].map((n) => `  - "${n}" (global)`).join('\n'),
    'partitura create': ([, , name]) => { s.partituras.add(name); created(`partitura:${name}`); },
  };
  s.run = (bin, args) => {
    s.calls.push(args);
    if (pending?.(args)) {
      pending = undefined;
      throw Object.assign(new Error('failed'), { stderr: Buffer.from('maestri: boom') });
    }
    const handler = commands[args.slice(0, 2).join(' ')] ?? commands[args[0]];
    return handler(args) ?? '';
  };
  s.mutations = () => s.calls.filter((a) => !isRead(a));
  return s;
}

// Every model the manifest lists for a CLI, so the fake catalog holds each agent's first choice.
const modelsOf = (bin) => manifest.agents.filter((a) => a.command?.startsWith(`${bin} `))
  .flatMap((a) => a.models ?? [a.command.match(/(?:--model|-m) (\S+)/)[1]]);
const commandOf = (lines, name) => {
  const line = lines.find((l) => l.startsWith(`maestri recruit ${name} `));
  return line && JSON.parse(line.slice(line.indexOf('--command ') + '--command '.length));
};
const plugins = (...list) => JSON.stringify(list.map(([id, scope, enabled = true]) => ({ id, scope, enabled })));
const okTools = (over = {}) => ({
  onPath: () => true,
  codexModels: () => JSON.stringify({ models: modelsOf('codex').map((slug) => ({ slug })) }),
  agyModels: () => modelsOf('agy').map((id) => `${id}\tName`).join('\n'),
  claudePlugins: () => plugins(['ecc@ecc', 'user'], ['impeccable@impeccable', 'user']),
  ...over,
});

// The settings path inside the Formiga recruit line of a dry run. The line shows the command as a JSON string and the
// path may be quoted inside it, so both layers are undone instead of predicting how this platform formats the path.
function settingsOf(lines) {
  const line = lines.find((l) => l.startsWith('maestri recruit Formiga'));
  const command = JSON.parse(line.slice(line.indexOf('--command ') + '--command '.length));
  return command.match(/--settings (?:"([^"]*)"|(\S+))/).slice(1).find(Boolean);
}

function session(t, { maestri = fakeMaestri(), tools = okTools(), home: given } = {}) {
  const home = given ?? fs.mkdtempSync(path.join(os.tmpdir(), 'team-home-'));
  if (!given) t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const log = { out: [], err: [] };
  // `env: {}` keeps a MAESTRI_CLI set in the terminal running the tests from replacing the `maestri` binary name.
  const team = (...argv) => teamMain(argv, { kit, home, tools, env: {}, run: maestri.run,
    out: (m) => log.out.push(m), err: (m) => log.err.push(m) });
  const settings = path.join(home, '.vibecoding-devtools', 'team', 'task-runner-limited.json');
  return { maestri, home, log, team, settings };
}

test('a run that fails midway is finished by running the same command again, without duplicates', async (t) => {
  const failures = [
    (a) => a[0] === 'recruit' && a[1] === 'Forja',
    (a) => a[0] === 'connect' && a[1] === 'Regente' && a[2] === 'Sentinela',
    (a) => a[0] === 'note' && flag(a, '--name') === 'Decisions',
    (a) => a[0] === 'partitura' && a[1] === 'create',
  ];
  for (const failOn of failures) {
    const { maestri, log, team } = session(t, { maestri: fakeMaestri({ failOn }) });
    assert.equal(await team(), 1);
    const message = log.err.join('\n');
    assert.match(message, /maestri: boom/);
    assert.match(message, /Stopped at step \d+ of \d+ \(\d+ done\)\. Run the same command again to resume/);
    assert.equal(maestri.partituras.size, 0);

    assert.equal(await team(), 0);
    assert.deepEqual([...maestri.agents.keys()].sort(), manifest.agents.map((a) => a.name).sort());
    assert.ok(maestri.partituras.has(manifest.partitura.name));
    assert.ok(maestri.notes.has('Decisions') && maestri.portals.has('Gemini'));
    assert.equal(new Set(maestri.created).size, maestri.created.length, 'nothing is created twice');

    const before = maestri.created.length;
    assert.equal(await team(), 0);
    assert.equal(maestri.created.length, before, 'a third run creates nothing');
  }
});

test('missing prerequisites stop the run before any maestri command, exit 1, all listed', async (t) => {
  const tools = okTools({ onPath: (bin) => bin !== 'agy', claudePlugins: () => plugins(['impeccable@impeccable', 'user']),
    codexModels: () => JSON.stringify({ models: [] }) });
  for (const argv of [[], ['--dry-run']]) {
    const { maestri, log, team, home } = session(t, { tools });
    assert.equal(await team(...argv), 1);
    assert.deepEqual(maestri.calls, []);
    assert.equal(fs.existsSync(path.join(home, '.vibecoding-devtools')), false);
    const message = log.err.join('\n');
    assert.match(message, /Nothing changed\. Missing prerequisites:/);
    for (const part of ['Retina: agy is not on PATH', 'not in codex debug models', 'ECC is not installed']) {
      assert.ok(message.includes(part), part);
    }
  }
});

test('--dry-run reports the prerequisites, prints the file and commands, and writes and changes nothing', async (t) => {
  const { maestri, log, team, home, settings } = session(t);
  assert.equal(await team('--dry-run'), 0);
  assert.equal(log.out[0], 'Prerequisites found.');
  assert.ok(log.out.includes(`write ${settings}`));
  assert.equal(settingsOf(log.out), settings);
  assert.deepEqual(maestri.mutations(), []);
  assert.equal(fs.existsSync(path.join(home, '.vibecoding-devtools')), false);
});

test('the shown agent command carries the settings path whatever characters the home folder has', async (t) => {
  for (const given of ['C:/Users/RUNNER~1/x', path.join(os.tmpdir(), 'RUNNER~1'), path.join(os.tmpdir(), 'with space')]) {
    const { log, team, home } = session(t, { home: given });
    assert.equal(await team('--dry-run'), 0);
    const expected = path.join(home, '.vibecoding-devtools', 'team', 'task-runner-limited.json');
    assert.equal(settingsOf(log.out), expected, given);
  }
});

test('settings file: written once, kept if identical, a conflict if edited, replaced by --update-roles', async (t) => {
  const { maestri, team, settings, log } = session(t);
  assert.equal(await team(), 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(settings, 'utf8')),
    JSON.parse(fs.readFileSync(path.join(kit, 'team', 'settings', 'task-runner-limited.json'), 'utf8')));

  const old = new Date('2020-01-01T00:00:00Z');
  fs.utimesSync(settings, old, old);
  assert.equal(await team(), 0);
  assert.equal(fs.statSync(settings).mtimeMs, old.getTime(), 'identical content is left alone');

  fs.writeFileSync(settings, '{"edited":true}\n');
  const calls = maestri.mutations().length;
  assert.equal(await team(), 1);
  assert.match(log.err.join('\n'), /settings file .* exists with other content; rerun with --update-roles/);
  assert.equal(fs.readFileSync(settings, 'utf8'), '{"edited":true}\n');
  assert.equal(maestri.mutations().length, calls, 'a conflict changes nothing');

  assert.equal(await team('--update-roles'), 0);
  assert.equal(JSON.parse(fs.readFileSync(settings, 'utf8')).toolPermission, 'request-review');
});

test('Claude agents get a settings file that keeps only their plugins among those loading in every project', async (t) => {
  const tools = okTools({ claudePlugins: () => plugins(['ecc@ecc', 'user'], ['impeccable@impeccable', 'user'],
    ['other@synced', 'synced'], ['mine@x', 'project'], ['off@x', 'user', false], ['cc@builtin', 'user']) });
  const { log, team, settings } = session(t, { tools });
  assert.equal(await team('--dry-run'), 0);
  const file = path.join(path.dirname(settings), 'frontend-engineer.json');
  assert.ok(commandOf(log.out, 'Vitral').includes(file));
  assert.equal(await team(), 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).enabledPlugins,
    { 'ecc@ecc': false, 'impeccable@impeccable': true, 'other@synced': false });
  const reviewer = path.join(path.dirname(settings), 'code-reviewer.json');
  assert.equal(JSON.parse(fs.readFileSync(reviewer, 'utf8')).enabledPlugins['impeccable@impeccable'], false);
});

test('a plugin installed after the first run is not a conflict; --update-roles writes it to the settings file', async (t) => {
  const tools = okTools();
  const { team, settings } = session(t, { tools });
  assert.equal(await team(), 0);
  tools.claudePlugins = () => plugins(['ecc@ecc', 'user'], ['new@x', 'user']);
  assert.equal(await team(), 0);
  assert.equal(await team('--update-roles'), 0);
  const file = path.join(path.dirname(settings), 'code-reviewer.json');
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).enabledPlugins['new@x'], false);
});

test('an agent left out with --skip-missing gets no settings file', async (t) => {
  const tools = okTools({ agyModels: () => modelsOf('agy').filter((id) => !/flash|low/.test(id))
    .map((id) => `${id}\tName`).join('\n') });
  const { team, settings, maestri } = session(t, { tools });
  assert.equal(await team('--skip-missing'), 0);
  assert.equal(maestri.agents.has('Formiga'), false);
  assert.equal(fs.existsSync(settings), false);
});

test('--only recruits the named agents for the calling Maestro, without the rest, an unused portal or a partitura', async (t) => {
  const maestri = fakeMaestri();
  const { run } = maestri;
  maestri.run = (bin, args) => {
    const output = run(bin, args);
    return args[0] === 'list' ? output.replace('"Me", role: "Maestro"', '"Regente", role: "Team Maestro"') : output;
  };
  const tools = okTools({ onPath: (bin) => bin !== 'codex' });
  const { team, log, settings } = session(t, { maestri, tools });
  assert.equal(await team('--only', 'forja,Crivo'), 0, log.err.join('\n'));
  assert.deepEqual([...maestri.agents.keys()], ['Forja', 'Crivo']);
  assert.ok(maestri.ropes.has('Crivo|Forja') && maestri.ropes.has('Forja|Regente'));
  assert.equal(maestri.portals.size + maestri.partituras.size + maestri.presets.size, 0);
  assert.ok(fs.existsSync(path.join(path.dirname(settings), 'code-reviewer.json')));
  assert.equal(fs.existsSync(settings), false);

  assert.equal(await team('--only=Bussola'), 0, log.err.join('\n'));
  assert.deepEqual([...maestri.agents.keys()], ['Forja', 'Crivo', 'Bússola']);
  assert.equal(new Set(maestri.created).size, maestri.created.length, 'nothing is created twice');
});

test('--only leaves the settings of other agents alone and creates no note that nobody present uses', async (t) => {
  const { maestri, team, log, settings } = session(t);
  const other = path.join(path.dirname(settings), 'frontend-engineer.json');
  assert.equal(await team('--only', 'Vitral'), 0, log.err.join('\n'));
  fs.writeFileSync(other, '{"mine":true}');
  assert.equal(await team('--only', 'Sonda'), 0, log.err.join('\n'));
  assert.equal(await team('--only', 'Crivo', '--update-roles'), 0, log.err.join('\n'));
  assert.equal(fs.readFileSync(other, 'utf8'), '{"mine":true}');
  assert.equal(maestri.notes.has('Team Roster'), false);
});

test('--only with an unknown or missing name changes nothing', async (t) => {
  const { team, log, maestri } = session(t);
  assert.equal(await team('--only', 'Forja,Nobody'), 1);
  assert.match(log.err.join('\n'), /--only: no agent named "Nobody"\. The team has Regente, /);
  assert.equal(await team('--only'), 2);
  assert.deepEqual(maestri.mutations(), []);
});

test('--roles-only writes no settings file and needs no agent CLI', async (t) => {
  const { maestri, team, home } = session(t, { tools: okTools({ onPath: (bin) => bin === 'maestri' }) });
  assert.equal(await team('--roles-only'), 0);
  assert.equal(maestri.roles.size, manifest.agents.length);
  assert.equal(fs.existsSync(path.join(home, '.vibecoding-devtools')), false);
});

test('an account without an agent\'s first model runs the next one in its list and says so', async (t) => {
  const tools = okTools({ agyModels: () => modelsOf('agy').filter((id) => !id.includes('carbon'))
    .map((id) => `${id}\tName`).join('\n') });
  const { log, team } = session(t, { tools });
  assert.equal(await team('--dry-run'), 0);
  assert.match(commandOf(log.out, 'Alicerce'), /^agy --model gemini-4-hydrogen-xhigh /);
  assert.ok(log.out.includes('Alicerce runs gemini-4-hydrogen-xhigh (first choice gemini-4-carbon-medium).'));
});

test('an agent with no model to run stops the run with the way out; --skip-missing recruits the others', async (t) => {
  const tools = okTools({ agyModels: () => modelsOf('agy').filter((id) => !id.startsWith('gemini-4-hydrogen-h')
    && !id.startsWith('gemini-4-hydrogen-m')).map((id) => `${id}\tName`).join('\n') });
  const stopped = session(t, { tools });
  assert.equal(await stopped.team(), 1);
  assert.deepEqual(stopped.maestri.mutations(), []);
  assert.match(stopped.log.err.join('\n'), /Agents with no model to run:\n- Retina: "gemini-4-hydrogen-medium", "gemini-4-hydrogen-high" not in agy models\n.*--skip-missing/s);

  const { maestri, log, team } = session(t, { tools });
  assert.equal(await team('--skip-missing'), 0);
  assert.equal(maestri.agents.has('Retina'), false);
  assert.ok(maestri.agents.has('Forja') && maestri.agents.has('Vitral'));
  assert.equal(maestri.calls.some((a) => a[0] === 'connect' && a.includes('Retina')), false);
  assert.equal(maestri.partituras.size, 0, 'an incomplete team is not saved as the partitura');
  assert.match(log.out.join('\n'), /Left out \(--skip-missing\), so the partitura is not saved:\n- Retina/);
});

test('--model sets one agent\'s model, and a malformed --model is a usage error', async (t) => {
  const { log, team } = session(t);
  assert.equal(await team('--dry-run', '--model', 'Retina=gemini-4-hydrogen-high'), 0);
  assert.match(commandOf(log.out, 'Retina'), /^agy --model gemini-4-hydrogen-high /);
  const bad = session(t);
  assert.equal(await bad.team('--model', 'Retina'), 2);
  assert.match(bad.log.err[0], /--model needs <Agent>=<model id>/);
});

test('an agent already on the canvas keeps its command: no model needed, no fallback reported', async (t) => {
  const tools = okTools({ agyModels: () => modelsOf('agy').filter((id) => !id.startsWith('gemini-4-hydrogen-h')
    && !id.startsWith('gemini-4-hydrogen-m') && !id.includes('carbon')).map((id) => `${id}\tName`).join('\n') });
  const maestri = fakeMaestri();
  maestri.agents.set('Retina', 'Visual QA Inspector');
  maestri.agents.set('Forja', 'Backend Engineer');
  maestri.agents.set('Guindaste', 'DevOps Engineer');
  maestri.agents.set('Sonda', 'Research Analyst');
  const { log, team } = session(t, { maestri, tools });
  assert.equal(await team('--dry-run'), 0);
  assert.equal(log.out.some((l) => l.startsWith('Forja runs') || l.startsWith('Left out')), false);
  assert.ok(log.out.includes('Alicerce runs gemini-4-hydrogen-xhigh (first choice gemini-4-carbon-medium).'));
});

test('agents on a CLI the kit install did not choose are left out, as for a missing CLI', async (t) => {
  const { log, team, home } = session(t);
  const state = path.join(home, '.vibecoding-devtools', 'state.json');
  fs.mkdirSync(path.dirname(state), { recursive: true });
  fs.writeFileSync(state, JSON.stringify({ version: '1.1.0', items: [], choices: { clis: ['claude', 'agy'] } }));
  assert.equal(await team('--dry-run'), 1);
  assert.match(log.err.join('\n'), /Aquarela: codex was not chosen in the kit install \(--clis claude,agy\)/);
  log.err.length = 0;
  assert.equal(await team('--dry-run', '--skip-missing'), 0);
  assert.equal(log.out.some((l) => l.startsWith('maestri recruit Aquarela')), false);
});

test('--clis none at install means no CLI for the team, not every CLI', async (t) => {
  const { log, team, home } = session(t);
  const state = path.join(home, '.vibecoding-devtools', 'state.json');
  fs.mkdirSync(path.dirname(state), { recursive: true });
  fs.writeFileSync(state, JSON.stringify({ version: '1.1.0', items: [], choices: { clis: [] } }));
  assert.equal(await team('--dry-run'), 1);
  assert.match(log.err.join('\n'), /Forja: agy was not chosen in the kit install \(--clis none\)/);
});

test('--model takes only a model id token, never shell syntax', async (t) => {
  const { log, team } = session(t);
  assert.equal(await team('--dry-run', '--model', 'Vitral=x;rm'), 2);
  assert.match(log.err[0], /--model needs <Agent>=<model id>/);
});
