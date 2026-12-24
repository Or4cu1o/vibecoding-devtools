// Third-party planning performs no commands or writes; only fetchEcc downloads the repository.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { pinnedRef } from "./repin-marketplace.mjs";

export const thirdParty = JSON.parse(fs.readFileSync(new URL("./third-party.json", import.meta.url), "utf8"));
const CLIS = ["claude", "codex", "agy"];
const providers = { claude: "claude", codex: "codex", agy: "antigravity" };
const versionOf = (value) => typeof value === "string" ? value.match(/\d+\.\d+\.\d+(?:-[\w.-]+)?/)?.[0] ?? null : null;

// Read install-state only; return ECC records and warnings.
export function detectThirdParty(home, project = null) {
  if (!home) throw new Error("detectThirdParty requires home");
  const result = { ecc: [], warnings: [] };
  const locations = [["claude", "global", path.join(home, ".claude", "ecc", "install-state.json")]];
  if (project) locations.push(
    ["claude", "project", path.join(project, ".claude", "ecc", "install-state.json")],
  );
  for (const [cli, scope, file] of locations) {
    let text;
    try { text = fs.readFileSync(file, "utf8"); }
    catch (error) {
      if (["ENOENT", "ENOTDIR"].includes(error.code)) continue;
      throw error;
    }
    const item = { cli, scope, method: "npx", file, version: null };
    try {
      const state = JSON.parse(text.replace(/^\uFEFF/, ""));
      if (!state || typeof state !== "object" || Array.isArray(state)) throw new Error("object expected");
      // Numeric schemaVersion or version describes the format rather than the ECC release.
      item.version = versionOf(state.eccVersion) ?? versionOf(state.packageVersion)
        ?? versionOf(state.source?.version) ?? versionOf(state.version);
    } catch (error) {
      item.error = `Invalid install-state: ${file}: ${error.message}`;
      result.warnings.push(item.error);
    }
    result.ecc.push(item);
  }
  return result;
}

function findPlugin(detection, cli, owner, scope) {
  const uniqueList = detection.installed?.plugins?.[cli] ?? detection.plugins?.[cli];
  const items = Array.isArray(uniqueList) ? uniqueList
    : uniqueList?.state === "known" && Array.isArray(uniqueList.items) ? uniqueList.items : null;
  if (!items || items.some((item) => typeof item?.installed !== "boolean")) return { known: false, error: uniqueList?.error };
  // Claude calls global scope "user".
  const scopeOf = (item) => item.scope === "user" ? "global" : item.scope;
  const matches = items.filter((item) => {
    const name = item.id ?? item.name ?? "";
    return item.installed
      && (owner === "ecc" ? /\b(?:ecc|everything-claude-code)\b/i.test(name) : /\bimpeccable\b/i.test(name));
  });
  // User/global plugins are also loaded in projects, where the project's own entry comes first.
  const plugin = matches.find((item) => scopeOf(item) === scope)
    ?? matches.find((item) => !item.scope || scopeOf(item) === "global");
  return { known: true, plugin };
}

const older = (version, pinned) => Boolean(version)
  && version.localeCompare(pinned, undefined, { numeric: true }) < 0;

// The installed skill as { version }, null when there is none. The version comes from its frontmatter.
function impeccableSkill(cli, root, local) {
  const directories = cli === "claude" ? [".claude"] : cli === "codex" ? [".agents"]
    : local ? [".agents", ".agent"] : [path.join(".gemini", "config")];
  for (const directory of directories) {
    try {
      const text = fs.readFileSync(path.join(root, directory, "skills", "impeccable", "SKILL.md"), "utf8");
      const frontmatter = text.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";
      return { version: versionOf(frontmatter.match(/^\s*version:\s*(.+)$/m)?.[1]) };
    } catch (error) {
      if (!["ENOENT", "ENOTDIR"].includes(error.code)) throw error;
    }
  }
  return null;
}

// Return commands with warnings attached to the list for callers to display.
// Accept detection.thirdParty or detection.installed.thirdParty.
// Use previously queried detection.installed.plugins lists without invoking CLIs.
export function thirdPartyActions(choices, detection = {}, paths = {}) {
  const { home, project } = paths;
  if (!home) throw new Error("paths.home is required");
  if (!["global", "project"].includes(choices.scope)) throw new Error("Invalid scope");
  const local = choices.scope === "project";
  if (local && !project) throw new Error("Project scope requires paths.project");
  const select = (owner) => {
    const items = [...new Set(choices[owner]?.clis ?? [])];
    if (items.some((cli) => !CLIS.includes(cli))) throw new Error("Invalid CLI");
    return CLIS.filter((cli) => items.includes(cli));
  };
  const eccClis = select("ecc"), impeccableClis = select("impeccable");
  if (eccClis.includes("agy")) throw new Error("ECC is not supported on Antigravity");
  const installed = detection.thirdParty ?? detection.installed?.thirdParty ?? detectThirdParty(home, project);
  const actions = [];
  actions.warnings = [...(installed.warnings ?? [])];
  const npx = (detection.platform ?? process.platform) === "win32" ? "npx.cmd" : "npx";
  const cwd = project ?? home;
  const codexHome = path.join(home, ".codex");
  // A Claude Code plugin whose marketplace the kit pinned stays on that tag forever unless the kit moves the pin.
  const updatePinnedPlugin = (owner, plugin) => {
    const { claudeMarketplace, plugin: id, version } = thirdParty[owner];
    const scope = plugin.scope ?? "user";
    if (!["user", "project"].includes(scope)) return false;
    const file = path.join(scope === "project" ? project : home, ".claude", "settings.json");
    const [url, ref] = claudeMarketplace.split("#");
    const name = id.split("@")[1];
    if (!pinnedRef(file, name, url)) return false;
    const script = fileURLToPath(new URL("./repin-marketplace.mjs", import.meta.url));
    // Planned only while the plugin is old, so a run that failed halfway simply repeats them.
    const extra = { idempotent: true, description: `${owner} in claude: update the plugin to ${version}` };
    add(owner, "claude", process.execPath, [script, file, name, url, ref], "update", extra);
    add(owner, "claude", claudeCmd, ["plugin", "marketplace", "add", claudeMarketplace, "--scope", scope], "update",
      extra);
    add(owner, "claude", claudeCmd, ["plugin", "update", id, "--scope", scope], "update", extra);
    return true;
  };
  const preservePlugin = (owner, cli) => {
    const { plugin } = findPlugin(detection, cli, owner, choices.scope);
    if (!plugin) return false;
    const version = versionOf(plugin.version);
    const pinned = thirdParty[owner].version;
    const outdated = older(version, pinned);
    if (cli === "claude" && outdated && updatePinnedPlugin(owner, plugin)) return true;
    const description = `${owner} in ${cli} already installed as a plugin (${version ?? "version unknown"}); active method preserved.`;
    actions.push({ type: "summary", owner, cli, scope: choices.scope, situation: "same",
      version, method: "plugin", description });
    actions.warnings.push(description);
    if (outdated) actions.warnings.push(`${owner} in ${cli} is outdated: installed plugin ${version}, kit pins ${pinned}. Update through the plugin channel`
      + `${cli === "claude" ? ` (claude plugin marketplace update ${thirdParty[owner].plugin.split("@")[1]}, then claude plugin update `
        + `${thirdParty[owner].plugin} --scope ${plugin.scope ?? "user"})` : ""}; no alternate installation scheduled.`);
    return true;
  };
  const situation = (owner, cli, method) => {
    const { known, plugin, error } = findPlugin(detection, cli, owner, choices.scope);
    if (!known) {
      const name = owner === "ecc" ? "ECC" : "Impeccable";
      actions.warnings.push(`Could not confirm whether ${name} is already installed as a plugin in ${cli}; installation blocked${error ? ` (${error})` : ""}.`);
      return "conflict";
    }
    if (plugin) {
      if (method !== "plugin") {
        actions.warnings.push(`${owner} in ${cli} already installed as a plugin; active method preserved.`);
        return "same";
      }
      const version = versionOf(typeof plugin === "string" ? plugin : plugin.version);
      return !version || version === thirdParty[owner].version ? "same" : "update";
    }
    const previous = (installed[owner] ?? []).find((i) => i.cli === cli && i.scope === choices.scope);
    if (!previous) return "new";
    if (previous.error) return "conflict";
    if (previous.method && previous.method !== method) {
      const move = owner === "ecc" && cli === "claude" && previous.method === "npx"
        ? ` To use the plugin, run npx ${thirdParty.ecc.packageName}@${thirdParty.ecc.version} uninstall --target `
          + `${previous.scope === "project" ? "claude-project" : "claude"} and install again.` : "";
      actions.warnings.push(`${owner} in ${cli} already installed through ${previous.method}; active method preserved.${move}`);
      return "same";
    }
    if (!previous.version) actions.warnings.push(`${owner} in ${cli} already installed without a version; installation preserved.`);
    return !previous.version || previous.version === thirdParty[owner].version ? "same" : "update";
  };
  const add = (owner, cli, cmd, args, state, extra = {}) => {
    actions.push({ type: "command", owner, cli, cmd, args, cwd, env: {}, scope: choices.scope,
      version: thirdParty[owner].version, situation: state, description: `${owner} in ${cli}`, ...extra });
  };
  // Claude Code gets ECC and Impeccable as native plugins, from marketplaces pinned to the kit's versions, in the
  // user scope (global) or the project scope. The kit still copies ECC's rules, which the plugin does not carry.
  const claudeCmd = detection.clis?.find((c) => c.id === "claude")?.filePath ?? "claude";
  const claudeScope = local ? "project" : "user";
  const claudePlugin = (owner) => {
    const { claudeMarketplace, plugin } = thirdParty[owner];
    const state = situation(owner, "claude", "plugin");
    add(owner, "claude", claudeCmd, ["plugin", "marketplace", "add", claudeMarketplace, "--scope", claudeScope], state);
    add(owner, "claude", claudeCmd, ["plugin", "install", plugin, "--scope", claudeScope], state,
      { uninstall: { cmd: claudeCmd, args: ["plugin", "uninstall", plugin, "--scope", claudeScope], cwd } });
    return state;
  };
  for (const cli of eccClis) {
    if (preservePlugin("ecc", cli)) continue;
    if (cli === "claude") {
      // An earlier install kept as it is ("same") gets no plugin, so the plugin's hooks do not apply to it.
      if (claudePlugin("ecc") !== "same" && !choices.ecc?.hooks) {
        actions.warnings.push("ECC as a Claude Code plugin always loads its hooks; turn single ones off with "
          + "ECC_DISABLED_HOOKS, or GateGuard with ECC_GATEGUARD=off, in the env of settings.json.");
      }
      continue;
    }
    if (cli === "codex" && !fs.existsSync(codexHome)) {
      actions.warnings.push("Open Codex once and run the installer again to install ECC on Codex.");
      continue;
    }
    const state = situation("ecc", cli, "plugin");
    if (cli === "codex") {
      const cmd = detection.clis?.find((c) => c.id === cli)?.filePath ?? "codex";
      const env = { CODEX_HOME: codexHome };
      add("ecc", cli, cmd, ["plugin", "marketplace", "add", thirdParty.ecc.marketplace], state, { env });
      add("ecc", cli, cmd, ["plugin", "add", thirdParty.ecc.plugin], state,
        { env, uninstall: { cmd, args: ["plugin", "remove", thirdParty.ecc.plugin], cwd, env } });
      if (choices.ecc?.hooks) actions.warnings.push("ECC hooks on Codex require approval in /hooks.");
      continue;
    }
  }
  if (impeccableClis.includes("claude") && !preservePlugin("impeccable", "claude")) {
    if (impeccableSkill("claude", local ? project : home, local)) {
      actions.warnings.push("impeccable in claude already installed through npx (its skill folder exists); active method preserved.");
    } else claudePlugin("impeccable");
  }
  if (impeccableClis.some((cli) => cli !== "claude")) {
    const packageName = `${thirdParty.impeccable.packageName}@${thirdParty.impeccable.version}`;
    const manualClis = impeccableClis.filter((cli) => cli !== "claude" && !preservePlugin("impeccable", cli));
    // An older skill is updated by the same install command; one without a readable version stays as it is.
    const skills = new Map(manualClis.map((cli) => [cli, impeccableSkill(cli, local ? project : home, local)]));
    const outdated = (cli) => older(skills.get(cli)?.version, thirdParty.impeccable.version);
    const missingItems = manualClis.filter((cli) => !skills.get(cli) || outdated(cli));
    // Group only CLIs with matching situations to avoid reinstalling an existing provider.
    const groups = new Map();
    for (const cli of missingItems.length ? missingItems : manualClis) {
      const found = missingItems.length ? situation("impeccable", cli, "npx") : "same";
      const state = found === "new" && outdated(cli) ? "update" : found;
      if (!groups.has(state)) groups.set(state, []);
      groups.get(state).push(cli);
    }
    if (!groups.size) return actions;
    const warning = `Impeccable ${thirdParty.impeccable.version} does not support uninstalling; manually check created files before removing them.`;
    actions.warnings.push(warning);
    const extra = { cwd: local ? project : home, env: { DO_NOT_TRACK: "1" }, warning };
    const telemetryState = [...groups.keys()].every((state) => state === "same") ? "same" : "new";
    add("impeccable", manualClis[0], npx, ["-y", packageName, "telemetry", "off"], telemetryState, extra);
    for (const [state, clis] of groups) add("impeccable", clis[0], npx,
      ["-y", packageName, "install", `--providers=${clis.map((cli) => providers[cli]).join(",")}`,
        local ? "--project" : "--global", "-y",
        ...(choices.impeccable?.hooks === true ? [] : ["--no-hooks"])], state, { ...extra, clis });
  }
  return actions;
}

// Inside a git hook or alias, git exports variables that point every command at the user's repository instead of cwd.
export function gitEnvironment(env = process.env) {
  const repository = /^GIT_(?:DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|NAMESPACE|PREFIX|SHALLOW_FILE|GRAFT_FILE|CONFIG|CONFIG_PARAMETERS|CONFIG_COUNT)$/i;
  return Object.fromEntries(Object.entries(env).filter(([name]) => !repository.test(name)));
}

// Explicit fetching is separate from planning; cacheDir is the installer cache directory.
// Return paths.ecc; injected execution keeps tests offline.
export function fetchEcc(cacheDir, { execute = spawnSync } = {}) {
  if (!cacheDir) throw new Error("fetchEcc requires cacheDir");
  const cache = path.resolve(cacheDir);
  const destination = path.join(cache, `ecc-${thirdParty.ecc.version}`);
  const run = (args, cwd) => {
    const r = execute("git", args, { cwd, env: gitEnvironment(), encoding: "utf8", shell: false, windowsHide: true });
    if (r.error) throw r.error;
    if (r.status !== 0) throw new Error(`Failed to fetch ECC: ${r.stderr ?? r.status}`);
    return String(r.stdout ?? "").trim();
  };
  if (fs.existsSync(destination)) {
    const tag = run(["describe", "--tags", "--exact-match", "HEAD"], destination);
    if (tag !== thirdParty.ecc.tag || !fs.existsSync(path.join(destination, "rules"))) {
      throw new Error(`Invalid ECC cache: ${destination}; expected ${thirdParty.ecc.tag} with rules`);
    }
    return destination;
  }
  fs.mkdirSync(cache, { recursive: true });
  run(["clone", "--depth", "1", "--branch", thirdParty.ecc.tag, thirdParty.ecc.repository, destination], cache);
  return destination;
}
