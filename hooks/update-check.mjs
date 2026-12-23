import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { isMain } from './lib/io.mjs';

const REGISTRY = 'https://registry.npmjs.org/-/package/vibecoding-devtools/dist-tags';
const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 3000;
const MAESTRI_TIMEOUT_MS = 2000;
// Only plain releases reach the context, so a registry answer can never carry other text into it.
const RELEASE = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/;
const isRelease = (version) => typeof version === 'string' && RELEASE.test(version);

export function isNewer(candidate, installed) {
  if (!isRelease(candidate) || !isRelease(installed)) return false;
  const [a, b] = [candidate, installed].map((version) => version.split('.').map(Number));
  const index = a.findIndex((part, i) => part !== b[i]);
  return index !== -1 && a[index] > b[index];
}

function readJson(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
}

async function fetchLatest() {
  const response = await fetch(REGISTRY, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  return response.ok ? (await response.json()).latest : null;
}

async function latestVersion(directory, { now, fetchVersion }) {
  const file = join(directory, 'update-check.json');
  const cached = readJson(file);
  const age = now - cached?.checkedAt;
  if (age >= 0 && age < CHECK_INTERVAL_MS) return cached.latest;
  // Sessions starting together may each ask. That is harmless, while claiming the check could let another agent take it
  // and leave the Maestro without its notice.
  let latest = null;
  try { latest = await fetchVersion(); } catch { /* Offline: try again after the interval. */ }
  // A failed check is recorded too, so working offline never delays every session.
  const record = { checkedAt: now, latest: isRelease(latest) ? latest : isRelease(cached?.latest) ? cached.latest : null };
  try {
    mkdirSync(directory, { recursive: true });
    const temporary = `${file}.${process.pid}.tmp`;
    writeFileSync(temporary, JSON.stringify(record) + '\n', { mode: 0o600 });
    renameSync(temporary, file);
  } catch { /* Without a cache the check still answers. */ }
  return record.latest;
}

export function isMaestro(list) {
  return /^\s*- name: .*\bmaestro: true\s*$/m.test(list.split(/^Connected /m)[0]);
}

function askMaestri(env) {
  return isMaestro(execFileSync(env.MAESTRI_CLI || 'maestri', ['list'],
    { encoding: 'utf8', timeout: MAESTRI_TIMEOUT_MS, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }));
}

export async function updateNotice({ home = homedir(), env = process.env, now = Date.now(),
  fetchVersion = fetchLatest, maestro = () => askMaestri(env) } = {}) {
  if (env.CI || env.NO_UPDATE_NOTIFIER) return null;
  const directory = join(home, '.vibecoding-devtools');
  const installed = readJson(join(directory, 'state.json'))?.version;
  if (!isRelease(installed)) return null;
  const latest = await latestVersion(directory, { now, fetchVersion });
  if (!isNewer(latest, installed)) return null;
  // On the Maestri canvas only the Maestro hears about it, not every agent of the team.
  if (env.MAESTRI_TERMINAL_ID && !maestro()) return null;
  return `vibecoding-devtools ${latest} is on npm and this machine has ${installed}. In your next reply, tell the user`
    + ` in one line, in their language, and recommend \`npx -y vibecoding-devtools@${latest} update --yes\`.`
    + ' Do not update without their OK, and do not check again in this session.';
}

if (isMain(import.meta.url)) {
  try {
    const additionalContext = await updateNotice();
    if (additionalContext) {
      process.stdout.write(`${JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext } })}\n`);
    }
  } catch { /* A version check must never disturb a session. */ }
}
