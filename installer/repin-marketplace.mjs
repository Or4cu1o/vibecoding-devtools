// Points a marketplace the kit pinned in Claude Code's settings at a newer tag. Claude Code refuses to add a known
// marketplace from another ref, and removing it would uninstall its plugins from every project, so only the ref moves.
// Usage: node repin-marketplace.mjs <settings.json> <marketplace> <repository url> <ref>
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { isMain } from '../hooks/lib/io.mjs';

const parse = (text) => JSON.parse(text.replace(/^\uFEFF/, ''));
const read = (file) => parse(fs.readFileSync(file, 'utf8'));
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
  const text = fs.readFileSync(target, 'utf8');
  const settings = parse(text);
  const old = sourceOf(settings, name).ref;
  if (old === ref) return;
  sourceOf(settings, name).ref = ref;
  // Change only the tag, keeping the user's formatting; rewrite the file only when the tag appears elsewhere too.
  const edited = text.replace(JSON.stringify(old), () => JSON.stringify(ref));
  const content = isDeepStrictEqual(parse(edited), settings) ? edited : `${JSON.stringify(settings, null, 2)}\n`;
  const temporary = `${target}.${randomUUID()}.tmp`;
  fs.writeFileSync(temporary, content, { mode: fs.statSync(target).mode });
  fs.renameSync(temporary, target);
}

if (isMain(import.meta.url)) repin(...process.argv.slice(2));
