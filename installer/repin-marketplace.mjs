// Points a marketplace the kit pinned in Claude Code's settings at a newer tag. Claude Code refuses to add a known
// marketplace from another ref, and removing it would uninstall its plugins from every project, so only the ref moves.
// Usage: node repin-marketplace.mjs <settings.json> <marketplace> <repository url> <ref>
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { isMain } from '../hooks/lib/io.mjs';

const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const sourceOf = (settings, name) => settings?.extraKnownMarketplaces?.[name]?.source;

// The ref the settings pin for this repository; null when it is missing, unpinned or comes from somewhere else.
export function pinnedRef(file, name, url) {
  let source;
  try { source = sourceOf(read(file), name); }
  catch { return null; }
  return source?.source === 'git' && source.url === url && typeof source.ref === 'string' ? source.ref : null;
}

export function repin(file, name, url, ref) {
  if (!pinnedRef(file, name, url)) throw new Error(`No pinned ${name} marketplace from ${url} in ${file}`);
  const target = fs.realpathSync(file);
  const settings = read(target);
  if (sourceOf(settings, name).ref === ref) return;
  sourceOf(settings, name).ref = ref;
  const temporary = `${target}.${randomUUID()}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(settings, null, 2)}\n`, { mode: fs.statSync(target).mode });
  fs.renameSync(temporary, target);
}

if (isMain(import.meta.url)) repin(...process.argv.slice(2));
