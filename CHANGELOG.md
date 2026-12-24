# Changelog

Notable changes to vibecoding-devtools. Format based on [Keep a
Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [SemVer](https://semver.org/).

## [Unreleased]

## [2.4.0] - 2026-12-24

### Added

- Partitura `Regente` (`team/partitura/Regente.maestripartitura`): the Maestro alone with the `Team Roster` and `Project
  Context` notes. It opens one agent, and Regente recruits each specialist when its first task is ready.

### Changed

- `vibecoding-devtools.maestripartitura` exported again with the current models, prompts and notes; it dated from 2.0.
  Its settings paths start with `$HOME`, so they work outside the machine that exported it.
- `validate-kit` checks the partitura files: the pinned kit version and settings paths tied to one machine.

## [2.3.0] - 2026-12-24

### Added

- `required-skills` rule: Impeccable and Hallmark are mandatory for every interface or design task, Ponytail for code,
  and Cloudflare's security audit for High-risk work and audits, with no exception for small changes. `DESIGN.md` comes
  first, written with Impeccable, and interface reports carry a `Design:` evidence line. Bússola, Vitral, Retina,
  Sentinela, Regente and the agents that touch code have it in their prompts.
- The installer fetches Hallmark, Ponytail and the security audit from their official repositories, pinned by full
  commit, and copies them to the skills folder of every selected CLI, tracked like the kit's own skills.
- `required-skills` hook (Claude Code): denies an edit until the design skills or Ponytail, as the file needs, are
  loaded in the session. `security-audit`, skills that are not installed, writes through the shell and the other CLIs
  depend on the rule and the prompts.

### Changed

- Impeccable 4.13.20 (was 4.8.0), now installed by default on the CLIs in `--clis`; `--impeccable none` leaves it out.

### Fixed

- `update` now updates Impeccable. Older skills on Codex and Antigravity counted as identical, and a Claude Code plugin
  installed by the kit stayed on the tag of its first installation.
- Downloading ECC from inside a git hook or alias could act on the user's repository: the installer now drops the
  variables git exports there.

## [2.2.0] - 2026-12-23

### Added

- `model-migration` skill: moves a project's agents to a new model when the project does not call a model API. It
  follows the method of Claude Code's `/claude-api migrate` (scope and target stated, inventory, provenance, dated
  patterns, keep list, report with `file:line` and a proposed diff, verification on real tasks), runs
  `/claude-api prompt-audit` as its engine where that skill exists, and adds what it does not see: Maestri roles,
  notes and presets, launch commands, model pins and files read by several models. The session running it moves last:
  it saves its state and asks the human to compact it and switch its model, or to relaunch it. Listed in the project
  template.

- `update-check` hook: when a Claude Code session starts, compares the installed kit with the latest on npm and, only
  when there is a newer one, asks the agent to tell the user and recommend the update. It asks npm about once a day,
  costs no tokens while the kit is current, speaks only to the Maestro on the Maestri canvas and never updates on its
  own; `NO_UPDATE_NOTIFIER=1` turns it off. In Codex and Antigravity, the Maestro checks once in the `maestri-budget`
  survey.

### Changed

- Team model map reviewed with new independent benchmarks (snapshot in `maestri-budget`, `model-evaluation.md`):
  Regente runs Claude Opus 5.6 high, with Claude Fable 5.2 documented as the owner's alternative; Sentinela Opus 5.6;
  Vitral, Bússola and Crivo Sonnet 5.6; Alicerce and Sonda Gemini 4 Neon; Forja and Guindaste Gemini Helium high;
  Ensaio and Retina Helium medium; Formiga Helium low, since Antigravity no longer lists Gemini 3.8 Flash.
  Between tasks, run `npx -y vibecoding-devtools@2.2.0 team --update-roles`, then move each agent already on the canvas
  with `maestri recruit --replace` (see "Update" in `team/README.md`), since a restart keeps its old launch command.
- First run of `model-migration` on the kit, for Claude Opus 5.6:
  - Reports keep the five-line limit, but every finding gets its own line outside it, so a review with many findings no
    longer loses some.
  - The Maestro's delivery reports and task contracts stay complete; only messages to agents are kept to what the
    receiver acts on.
  - `/ecc:plan` only when the human wants to approve a plan first; the one-off "after two weeks" reminder is gone.
- `maestri-agent-cli` references: Claude Code model ids and the Antigravity 1.6.1 model list.

## [2.1.2] - 2026-12-18

### Changed

- The Maestro's role, the `Team Roster` note and the `maestri-budget` skill run `team --only` with the kit's version, so
  a newer release on npm does not recruit agents that differ from the installed roles. `validate-kit` checks every pin.
- `docs/installer.md`: a hook script edited by hand survives `update`, and how to replace it.

### Fixed

- Installer, project scope: ECC or Impeccable installed as a Claude Code plugin in another project of the machine was
  read as installed in the current one, which was left without it. The kit now reads `claude plugin list --json` and
  counts only the user's and the current project's plugins. This also ends the "Unrecognized plugin response format"
  block with plugins that come from a local folder.
- Installer: a warning printed before the Claude Code plugin list, or an unreadable path of another project in it, does
  not block the detection.

## [2.1.1] - 2026-12-18

### Fixed

- Installer: a Claude Code plugin installed both in the user scope and in a project was read as missing from the user
  scope. `update` then tried to add its marketplace again and stopped before copying the rules and skills.

## [2.1.0] - 2026-12-18

### Added

- Team: the Claude Code specialists start lean, each with a settings file in `~/.vibecoding-devtools/team/`: no MCP
  servers, bundled skills or ECC common rules, GateGuard off, subagents only for the designer, and only the plugins
  their role needs. A new
  session went from about 58k to 15k tokens. Codex runs with plugins and apps off.
- `team --only <Agent>,<Agent>`: recruit only the agents the work needs, with their role, model, lean settings and
  ropes, without a partitura. A Maestro of the team can run it from its own terminal.
- Installer: `--subagents` (also asked in the panel) installs eleven of the team's specialists as Claude Code subagents,
  for those who do not use Maestri. They are built from the same role texts and go to `.claude/agents/team-*.md` of the
  chosen scope; `update` and `uninstall` manage them like the rest of the kit.
- `maestri-budget`: an agent lifecycle. Recruit when the first task is ready, clear when a task is closed, dismiss when
  the plan has no more work for the agent. The skill is about a quarter shorter.
- `maestri-agent-cli` references: **Lean launch** per CLI, with measured effects. `maestri-budget`: effort follows the
  task, and the Maestro gives each agent only the plugins and MCP servers its project needs.
- `maestri-budget` reference `token-costs.md`: the same two tasks under the 2.0.0 launch and the lean one. The lean
  launch cost about 80 to 88% less, and a related task in the same session a third to a fifth of one in a new session.
- `base` rule: keep command outputs small. `maestri-usage` rule: wait for reports instead of reading terminals.

### Changed

- Agent messages: English only, at most five lines after the header, paths instead of pasted content, and nothing
  written in the terminal, since the human reads only the Maestro. The delegation footer is two lines that carry the
  whole format, so agents no longer load the `maestri-protocol` skill; the hook still accepts the older footer. Update
  the kit in every CLI before using the new one: hooks of earlier versions reject it.
- Team roles rewritten about a third shorter, each saying what its report covers. The Maestro maps an area once for
  several agents, and talks to the human in the human's language.
- Claude Code specialists answer in English and load neither the Maestro's rules nor its skills.
- Team model map: everyday effort is medium for the Claude specialists (Bússola moves to Sonnet 5.5), Gemini 4 Carbon
  medium for design and research, Hydrogen high for builders and medium for tests and visual checks. High effort stays
  with the Maestro. Run `team --update-roles`, then relaunch the agents, to apply it.

### Fixed

- The installer's main help lists `team --model` and `--skip-missing`.

## [2.0.0] - 2026-12-16

### Added

- `maestri-budget` skill: the Maestro surveys its environment (installed CLIs, plans, models, quota pools) at the start
  of a session and when a CLI, plan or model list changes, and records it in its ledger.
- `maestri-budget` reference `model-evaluation.md`: how to place models in tiers from independent coding, agentic and
  bug-fixing benchmarks (BenchLM model pages, Artificial Analysis), with a dated snapshot and the tiers it gives per
  CLI, so the Maestro researches only when something changed.
- `Team Roster` note: a dated model map with a first choice and alternatives per agent.

### Changed

- **Breaking**, installer: it no longer configures every installed CLI on its own. The panel asks which CLIs the user
  uses, with none preselected, and offers ECC and Impeccable only on those; without the panel, `--clis` is required
  unless `update` reuses saved choices. `team` leaves out agents on a CLI the kit install did not choose (`--clis none`
  counts as none), and `--model` accepts only model id characters.
- **Breaking**, installer: on Claude Code, ECC and Impeccable install as native plugins (`claude plugin marketplace add`
  pinned to `v2.2.3` and `skill-v4.8.0`, then `claude plugin install`, user or project scope), instead of `npx`. ECC's
  `agents.md` rule then matches the installed names (`ecc:planner`, `/ecc:plan`). Earlier npx installs are kept, with
  how to move to the plugin; the ECC plugin always loads its hooks, and a warning says how to turn them off (#4).
- `maestri-usage` rule, `maestri-budget` and `maestri-agent-cli` skills: the Maestro chooses each agent's CLI, model
  and effort from the survey and the model map, keeps what the user pinned, switches between tasks only and makes the
  change permanent by relaunching with `--replace --command` and updating the map. It never saves a partitura from a
  project, which would copy that project's notes into the template. Agents are `pinned` or the Maestro's; `fixed` and
  `managed` are gone, and the ledger records each agent's model and what is pinned. An agent out of quota stops and
  moves along the map after its report; pools above pace move one agent at a time; the survey flags paid credits
  that are already on.
- `model-tiers` rule: tiers are filled from independent benchmarks, not vendor claims.
- Team: builders move to Google AI Ultra (Alicerce, Forja, Guindaste, Sonda on Gemini 4 Carbon high; Ensaio and
  Retina on Gemini 4 Hydrogen), Crivo to Sonnet 5.5 high, Aquarela to gpt-6.2-sol. Formiga's alternatives stay on
  Antigravity, where its allowlist works. Reviewer roles state read-only and their tools without naming a CLI; Sonda
  and Retina no longer assume a small pool. The Maestro role asks the user before paid credits, quota resets, an
  account the survey did not list or a second account of the same CLI, a plan change, a pinned model, presets and
  partituras. The team README says to save and export the partitura only from a canvas with the kit's notes.
- `maestri-agent-cli` references: reading the plan without a session (`claude auth status`; Codex `/status`, never
  `auth.json`), Codex 6.2 models, and Claude Code's paid usage switches need the user's OK.

### Fixed

- Installer: Codex plugin detection lists only the ECC and Impeccable marketplaces (`codex plugin list
  --marketplace`), well under a second, instead of the whole remote catalog that took over a minute and timed out,
  blocking ECC and Impeccable on Codex. A timeout is now named in the warning (#3).
- `team`: a Codex older than 0.166 cannot pair `--approve-for-me` with `--add-dir` and exits at start; the install
  now names that agent and its Codex version instead of recruiting a terminal that closes, and the `codex` reference
  and `cli-compatibility` record the minimum and the session-only workaround (#6).
- `team`: each Codex and Antigravity agent has a `models` list in order of preference and runs the first one its
  account lists, so a model missing from the account no longer stops the whole team. `--model <Agent>=<id>` sets one
  agent's model and `--skip-missing` recruits the others when an agent has no model (the partitura is then not saved).
  Every stop reason is still listed together (#5).
- `antigravity` reference, verified on 1.5.10 with Google AI Ultra: launch with `--model <id>` and no `--effort`,
  since an `--effort` that differs from the id's suffix stops the CLI; Gemini 4 models, Orchestrator and plans; the
  two Ultra pools, with Argon inside the Gemini group; `agy -p "/usage" --output-format json` reads quota without a
  model turn; the plan shows only in the banner and the `?` general tab; `/credits` when credits are off. Team
  commands no longer pass `--effort` to Antigravity.
- `maestri-usage` rule and `maestri-budget` skill: the Maestro also keeps its own context in check. Near about 60% it
  saves its state and stops to compact, or waits for the user to compact it when its CLI cannot.

## [1.1.0] - 2026-11-07

### Added

- `team/`: versioned source of a 13-agent web development team for Maestri (Maestro plus twelve specialists), with
  role prompts, the shared team protocol, the `Team Roster` and `Project Context` note templates, launch commands and
  the Task Runner's Antigravity allowlist. It backs the global partitura `vibecoding-devtools`, whose export from the
  Maestri app is `team/partitura/vibecoding-devtools.maestripartitura`, and ships in the npm package.
- `vibecoding-devtools team [--roles-only] [--update-roles] [--dry-run]`: installs that team through the `maestri` CLI
  from the `team/team.json` manifest. It stops on conflicts before any change, leaves identical roles alone and skips
  what the caller already reaches. Before any `maestri` command (also with `--dry-run`) it checks read-only that the
  CLIs, the Codex and Antigravity models in the manifest and ECC in Claude Code exist, and stops with exit 1 listing
  what is missing. A run that fails midway says so and is resumed by running the same command again.
- Team Task Runner: `--settings` takes a file, `~/.vibecoding-devtools/team/task-runner-limited.json`, written by `team`
  (kept when identical, a conflict when different unless `--update-roles`), instead of inline JSON that broke on
  PowerShell. `--update-roles` also replaces a Maestro preset whose command changed with `maestri preset set`.
- Team Claude agents and the team's own preset, `Team Maestro`, get `--add-dir ../../..` to reach the workspace root.
  The kit never creates or changes a preset named `Maestro Opus High`.
- `docs/maestri-remote.md`: Maestri on one computer with the CLIs on another (portals, downloads, screenshots).
- Maestri pack on Codex: global command rules (`~/.codex/rules/vibecoding-devtools-maestri.rules`) allow the `maestri`
  commands agents use (`ask`, `check`, `list`, `recall`, `floor status`, `note read|edit`, `portal`) without a human
  prompt and forbid `dismiss`, `note delete` and `portal close`.
- ECC on Claude Code: the installer adds GateGuard exemptions to `env.GATEGUARD_EXEMPT_GLOBS` in
  `~/.claude/settings.json` for Claude Code's temp directory, its auto memory and, with the Maestri pack, `.maestri/`
  folders. It keeps the user's globs and removes only its own on uninstall.
- `maestri-usage` rule: do not ask the user a question while a delegated task can still report back.
- `maestri-agent-cli`: verified notes for agents recruited with a role (`--add-dir ../../..`, Codex hook review at
  start, Antigravity folder trust), the verified Antigravity limited agent, and `--replace` with `--command`.

### Fixed

- `maestri-protocol` hook accepts the delegation footer's report-back line in single quotes as well as double quotes,
  each pair matching; the skill explains how to embed the footer in a double-quoted prompt and names the reporting
  agent, not the delegator, in the footer's header.
- `validate-kit` knows the external `maestri-portal`, `imagegen` and `impeccable` skills.
- `maestri-protocol` skill warns that messages built at run time (`$(cat file)`, variables) skip the hook.
- `.maestri/` is ignored by git, markdownlint and `validate-kit`.

## [1.0.2] - 2026-11-06

### Changed

- Release workflow runs in the GitHub environment `npm`, which the npm trusted publisher is bound to, and stages the
  version with `npm stage publish` for the owner to approve with 2FA before it becomes installable.
- `package.json` `repository.url` uses the `git+https` form npm normalizes to.

## [1.0.1] - 2026-11-06

### Added

- npm distribution as `vibecoding-devtools@1.0.1`, with tag-checked GitHub Actions trusted publishing (OIDC),
  provenance and owner setup instructions; pinned GitHub installation remains available as a fallback.

### Fixed

- Recognize Codex 0.167 remote marketplace tables and preserve installed vendor plugins, including Claude user
  scope, without duplicate manual installs. Report plugin versions and outdated pins through their existing
  channel while retaining ECC rules-only copies.
- Resolve entry-point symlinks so the installer runs through `npx` on Linux and macOS and symlinked hooks enforce
  their checks instead of silently exiting.

## [1.0.0] - 2026-11-06

### Added

- `update` command reuses saved installation choices and the recorded project root, with a fresh plan, explicit flag
  overrides and the same confirmation and dry-run safeguards as install.
- `full-suite` hook applies a soft block to full test suites in repositories with CI. Set `VIBECODING_FULL_SUITE=1`
  in the command for an intentional run; the hook follows the saved hooks choice during update.
- Maintainer rationale and review dates in [docs/rules-rationale.md](docs/rules-rationale.md), one section per affected
  rule or skill.

### Changed

- `update` removes tracked kit-owned items that left the kit, including files, managed blocks and hook registrations.
  Edited items are preserved with a warning, even with `--force`; third-party items are not removed.
- Recruited agents default to autonomous launch modes; `maestri-agent-cli` documents verified CLI flags, isolated
  command allowlists, effective-mode checks, task-boundary restarts, preset proposals and explicit authorization for
  dangerous bypass modes.
- Project-scope hooks now live in the repository, with portable commands in each CLI's project registration file.
  Commit the runtime, helpers and registrations to share them with the team; each Codex user still approves hooks in
  `/hooks`. Update migrates tracked home hooks, preserves edits and removes dropped project runtime files. Global
  hook installation is unchanged.
- Moved problem, cost and review metadata out of the testing, model-tiers and context-on-demand rules and the
  security-surfaces skill, keeping their loaded content focused on instructions.
- Hook documentation records the owner's dropped test-ratio idea and why it would flag High-risk work.

### Fixed

- Antigravity hook commands use paths relative to the folder containing `hooks.json`, with forward slashes and no
  quotes, so Node can start the hooks on Windows. Registration rejects paths with spaces or across Windows drives.
- Claude Code plugin-list parsing recognizes installed plugin blocks and their metadata, section headings and the
  official empty response, including output preceded by warnings.

## [0.2.0] - 2026-11-05

### Added

- Kit hooks `secret-scan` and `maestri-protocol` for Claude Code, Codex and Antigravity, with installer registration
  controlled by the panel and `--hooks`. Secret scanning is on by default; protocol checks require the Maestri pack.
  Codex requires approval in `/hooks`. Uncertain input allows execution; missing or failing gitleaks only warns.

### Changed

- Kit content, installer, commands and documentation are now in English; the root `README.md` stays in pt-BR.
- Renamed rules to `risk-process`, `testing`, `model-tiers`, `context-on-demand`, `maestri-messaging` and
  `maestri-usage`; skills to `risk-triage` and `security-surfaces`, with English paths under `surfaces/`; docs to
  `cli-compatibility.md` and `installer.md`. Code now lives under `installer/`, with English module names, commands
  and flags; the validator
  is `scripts/validate-kit.mjs`. No Portuguese aliases are retained.
- ECC is no longer installed on Antigravity: no commands, rules or flattening. Codex keeps its ECC plugin and routes
  rules from the `common` package; Impeccable remains available on all three CLIs.

## [0.1.0] - 2026-11-04

### Added

- Complete installer: panel with `@clack/prompts` and flags; action plan with new, same, update or conflict status;
  conversions for Codex (`AGENTS.md` block with a 32 KiB budget) and Antigravity (`trigger:` and flattened ECC packages
  with rewritten links); pinned ECC and Impeccable versions; state with locking, atomic writes and hash-based
  uninstall. Tested end to end on Linux and Windows.
- `maestri-agent-cli`: where each CLI lists exact model identifiers and how to pass them at launch.

## [0.0.2] - 2026-11-04

### Added

- GitHub Actions CI: markdownlint, kit structure validation (`scripts/validate-kit.mjs`) and secrets scanning with
  gitleaks. Actions pinned by SHA and gitleaks hash verified.
- `CLAUDE.md` with conventions and verification for kit contributors.
- The `maestri-budget` skill and `maestri-usage` rule: the Maestro reads quota and context only at checkpoints,
  calculates each quota's pace to last the full cycle and end nearly empty, and distributes work across CLIs; clears
  context before an unrelated task and compacts only between tasks. Model changes only for Antigravity agents the
  user marks as managed.
- Installer, stage 1: `node installer/cli.mjs detect` checks Node, git, Claude Code, Codex and Antigravity (version,
  folder and whether outside PATH), and suggests ECC rule packages from the project stack. Tests run in CI on Linux
  and Windows.

### Changed

- Dual review (Claude and Codex), with counterproposals until consensus:
  - `risk-process`: consistent blocking rule (Minor blocks only at High risk; Critical and Major predating the PR
    await the owner's decision); coverage and baseline with a single scope; path for projects without CI or reviewers;
    parallel work only across independent areas; lightweight-model triage never lowers the level.
  - `base`: secrets scan over staged changes (`gitleaks git --pre-commit --staged --redact`) and consulting official
    documentation for changing platforms.
  - `context-on-demand` loads only when editing `AGENTS.md`, `CLAUDE.md`, rules or skills (`paths:`).
  - `maestri-usage` shortened; `maestri-budget` with correct pace bands (above 1.0, quota runs out before renewal) and
    decisions based on the tightest window; `maestri-protocol` recognizes the delegation footer.
  - Installer: detection distinguishes unresponsive CLIs, reads quoted PATH entries, detects gitleaks and explains
    unrecognized projects; specification with pinned versions in every command and flattened rules for Antigravity.
  - Validator accepts CRLF and BOM, rejects block `description` and checks English references; also runs on Windows.
    `.gitattributes` enforces LF.
- `maestri-agent-cli`: the Maestro records each agent's CLI and account in a `ledger.md` in its own session folder and
  consults it before acting; when the screen differs from the reference, trusts the screen and tells the user; the
  skill no longer loads on every `maestri check`. References include Antigravity's three quotas (Gemini, Claude and GPT,
  Argon) and where to read context in each CLI.
- Markdown within 120 columns, with a language on every code block.
- Installer specification finalized: Node ≥ 22, `@clack/prompts` panel, ECC rules copied by our installer (`common`
  globally on all three CLIs and `web` only on Claude Code), modular ECC without `rules-core`, ECC hooks disabled by
  default and `uninstall` in 0.1.0.

## [0.0.1] - 2026-10-29

### Added

- `README.md` with kit contents.
- Rules: `base`, `risk-process`, `testing`, `model-tiers`, `context-on-demand` and `maestri-messaging`.
- Skills: `risk-triage`, `security-surfaces` (money and value, accounts and data, inputs and services, secrets and
  infrastructure surfaces), `maestri-protocol` and `maestri-agent-cli` (references for Antigravity, Claude Code and
  Codex).
- Templates in `templates/`: `.coderabbit.yaml`, `AGENTS.md` (routing and risk map) and `CLAUDE.md` importing
  `AGENTS.md`.
- Hook ideas in `hooks/README.md`, including Maestri protocol header validation.
- `docs/cli-compatibility.md`: how Claude Code, Codex and Antigravity load instructions, rules, skills, hooks and
  agents.
- `docs/installer.md`: installer specification.

### Changed

- License from GPL-2.0 to MIT.
- Review findings now use Critical, Major, Minor and Suggestion; Low, Medium and High are reserved for task risk.
  The blocking rule lives only in `risk-process`.
