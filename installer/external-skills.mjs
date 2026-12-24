// Third-party skills the kit's rules require (Hallmark, Ponytail, Cloudflare's security audit). Each comes from its
// official repository at a full commit SHA, so its content cannot change under the pin, and is then copied like a kit
// skill: tracked, updated and uninstalled by the kit. Their own installers and hooks never run.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { gitEnvironment, thirdParty } from './third-party.mjs';

export const externalSkills = thirdParty.skills;

const clone = (skill, cache) => path.join(cache, `skill-${skill.name}-${skill.commit}`);
const folder = (skill, cache) => path.join(clone(skill, cache), ...skill.path.split('/'));
const present = (skill, cache) => fs.existsSync(path.join(folder(skill, cache), 'SKILL.md'));

// Read-only: the skills already in the cache as [{ name, source }], and the ones still to download.
export function locateSkills(cache, { skills = externalSkills } = {}) {
  return { found: skills.filter((s) => present(s, cache)).map((s) => ({ name: s.name, source: folder(s, cache) })),
    missing: skills.filter((s) => !present(s, cache)) };
}

// Download what is missing and check what is cached; injected execution keeps tests offline.
export function fetchSkills(cacheDir, { skills = externalSkills, execute = spawnSync } = {}) {
  const cache = path.resolve(cacheDir);
  fs.mkdirSync(cache, { recursive: true });
  for (const skill of skills) {
    const git = (args, cwd) => {
      const r = execute('git', args, { cwd, env: gitEnvironment(), encoding: 'utf8', shell: false, windowsHide: true });
      if (r.error) throw r.error;
      if (r.status !== 0) throw new Error(`Failed to fetch the ${skill.name} skill: ${r.stderr || r.status}`);
      return String(r.stdout ?? '').trim();
    };
    const verify = (directory) => {
      if (git(['rev-parse', 'HEAD'], directory) !== skill.commit || git(['status', '--porcelain'], directory)) {
        throw new Error(`Invalid ${skill.name} skill cache: ${directory}; expected an unchanged ${skill.commit}`);
      }
    };
    const destination = clone(skill, cache);
    if (fs.existsSync(destination)) {
      verify(destination);
      continue;
    }
    // Downloaded aside and renamed when complete, so an interrupted download never looks like a valid cache.
    const partial = fs.mkdtempSync(path.join(cache, `partial-${skill.name}-`));
    try {
      git(['init', '--quiet'], partial);
      git(['config', 'core.autocrlf', 'false'], partial);
      git(['remote', 'add', 'origin', skill.repository], partial);
      // Written by hand: `git sparse-checkout set --no-cone` needs git 2.35.
      git(['config', 'core.sparseCheckout', 'true'], partial);
      fs.mkdirSync(path.join(partial, '.git', 'info'), { recursive: true });
      fs.writeFileSync(path.join(partial, '.git', 'info', 'sparse-checkout'), `/${skill.path}/\n`);
      git(['fetch', '--quiet', '--depth', '1', '--filter=blob:none', 'origin', skill.commit], partial);
      git(['checkout', '--quiet', '--detach', skill.commit], partial);
      verify(partial);
      if (!fs.existsSync(path.join(partial, ...skill.path.split('/'), 'SKILL.md'))) {
        throw new Error(`The ${skill.name} skill has no SKILL.md at ${skill.path}`);
      }
      fs.renameSync(partial, destination);
    } finally {
      fs.rmSync(partial, { recursive: true, force: true });
    }
  }
}
