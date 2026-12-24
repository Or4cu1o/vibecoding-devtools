# Web development team

A permanent multi-agent team for the Maestri canvas: one Maestro and twelve specialists for web apps, APIs,
automations, bots and services. This folder is the versioned source of the team. Maestri holds the live copy as global
roles and the global partituras `vibecoding-devtools` (the whole team) and `Regente` (the Maestro alone).

## Layout

| Path | Content |
|---|---|
| `roles/<role>.md` | Role prompt of each agent, without the shared block |
| `roles/_team-protocol.md` | Block appended to every role when it is installed |
| `notes/team-roster.md` | Permanent `Team Roster` note: agents, pools, topology, approvals, contingencies |
| `notes/project-context/*.md` | Blank pages of the `Project Context` fichário, filled per project |
| `team.json` | Manifest: agents, launch commands, colors, ropes, notes, portal and partitura |
| `subagents.json`, `roles/_subagent-protocol.md` | The specialists as Claude Code subagents: name, model, tools, when to use, and the block appended to each role |
| `settings/claude-agent.json` | Lean session settings of the Claude Code specialists; installed per agent as `~/.vibecoding-devtools/team/<role>.json` |
| `settings/task-runner-limited.json` | Antigravity session allowlist for the Task Runner; installed as a file in `~/.vibecoding-devtools/team/` |
| `partitura/vibecoding-devtools.maestripartitura` | The whole team, exported from the Maestri app: roles, commands, notes, portal, ropes |
| `partitura/Regente.maestripartitura` | Regente alone with the notes, exported the same way; it recruits the others with `team --only` |

The prompts rely on the kit rules (`base`, `risk-process`, `testing`, `maestri-messaging`) and the
`maestri-protocol`, `risk-triage`, `security-surfaces`, `maestri-agent-cli` and `maestri-budget` skills, installed for
every CLI by the kit installer; they do not repeat them.

## Agents

| Agent | Role | Launch command |
|---|---|---|
| Regente | Team Maestro | preset `Team Maestro` (Maestro on): `claude --model claude-opus-5-6 --effort high --permission-mode auto --add-dir ../../..` |
| Vitral | Frontend Engineer | `claude --model claude-sonnet-5-6 --effort medium --permission-mode auto --strict-mcp-config --settings <file> --add-dir ../../.. --disallowedTools Agent` |
| Bússola | UX/UI Designer | same as Vitral, without `--disallowedTools Agent` |
| Alicerce | Backend Architect | `agy --model gemini-4-neon-medium --mode auto --add-dir ../../..` |
| Sentinela | AppSec Auditor | `claude --model claude-opus-5-6 --effort medium --permission-mode auto --strict-mcp-config --settings <file> --add-dir ../../.. --disallowedTools Agent Edit Write NotebookEdit` |
| Crivo | Code Reviewer | `claude --model claude-sonnet-5-6 --effort medium --permission-mode auto --strict-mcp-config --settings <file> --add-dir ../../.. --disallowedTools Agent Edit Write NotebookEdit` |
| Guindaste | DevOps Engineer | `agy --model gemini-helium-high --mode auto --add-dir ../../..` |
| Forja | Backend Engineer | same as Guindaste |
| Ensaio | QA Engineer | `agy --model gemini-helium-medium --mode auto --add-dir ../../..` |
| Aquarela | Visual Asset Designer | `codex --no-daemon --approve-for-me --disable plugins --disable apps -m gpt-6.2-sol -c model_reasoning_effort=low --add-dir ../../..` |
| Retina | Visual QA Inspector | same as Ensaio |
| Sonda | Research Analyst | same as Alicerce |
| Formiga | Task Runner | `agy --model gemini-helium-low --mode accept-edits --add-dir ../../.. --settings <file>` |

- Recruits start in `<workspace>/.maestri/roles/<id>/`, so `--add-dir ../../..` always points at the workspace root.
  Every Claude command has it too. It is variadic: keep it before `--disallowedTools` or last. The preset
  `Team Maestro` (its own name, so the kit never creates or changes a generic preset such as `Maestro Opus High`)
  carries it as well; start a Maestro with it from a role folder, since from the workspace root `../../..` points
  three folders above it.
- To run the Maestro on Claude Fable 5.2 instead (stronger on long autonomous work, about three times the cost per
  task), set `--model claude-fable-5-2` in that preset with `maestri preset set`. A later `team --update-roles` puts
  Opus 5.6 back.
- `<file>` is in `~/.vibecoding-devtools/team/` (a path, quoted if it has spaces), written by `team` from `settings/`:
  `task-runner-limited.json` for Formiga, `<role file name>.json` for a Claude Code specialist (for example
  `frontend-engineer.json`). It is a stable path that does not depend on the npx cache and works in
  POSIX shells and PowerShell. Commands outside its allowlist prompt.
- The Claude Code specialists start lean: no MCP servers, bundled skills or ECC common rules, GateGuard off, no
  subagents (except Bússola, whose Impeccable critique runs in isolated ones), and of the plugins that load in every
  project (`claude plugin list --json`, scopes `user` and `synced`) only those in the agent's `plugins` list in
  `team.json`. Plugins a project enables for itself stay on. Regente adds what a project needs. The Maestro preset
  keeps the user's full setup.
- Antigravity commands carry no `--effort`: the effort is in the model id, and a different `--effort` stops the CLI.
- These commands follow the model map in `notes/team-roster.md` (efforts revised 2026-12-18) for Claude Max, ChatGPT
  Plus and Google AI Ultra. Regente surveys the environment at the start of a session and moves agents along the map
  when a model or plan is missing or a pool runs off pace (`maestri-budget` skill).
- Model ids change: check `codex debug models` and `agy models` before reusing a command.

## Without Maestri

`npx vibecoding-devtools install --clis claude --subagents` installs the specialists as Claude Code subagents, in
`~/.claude/agents/` or, with `--project`, in the repository's `.claude/agents/`. Your session takes Regente's place: it
delegates on its own from each description, or when you name one (`use team-code-reviewer on this branch`).

- Eleven agents, from the same role texts: all but Regente and Aquarela, whose image tool belongs to Codex. Names say
  the role (`team-backend-engineer`), since nobody sees a canvas. They report to your session, never to each other.
- Models follow the map's Claude column in `subagents.json`: Opus for architecture and security, Haiku for chores,
  Sonnet for the rest, all at medium effort (Haiku has none).
- `team-task-runner` has no allowlist of its own, unlike Formiga: like every subagent, it runs under the permission mode
  and rules of your session.
- Each starts with its own context and leaves only a short report in yours. They still share the session's hooks and
  settings, so the lean launch of the Maestri team does not apply to them.

## Topology

Regente connects to every agent. Peer ropes: Vitral with Bússola, Alicerce, Ensaio, Crivo and Retina; Bússola with
Retina and Aquarela; Alicerce with Forja, Guindaste and Sentinela; Forja with Ensaio, Crivo and Sentinela; Guindaste
with Sentinela and Crivo. Sonda and Formiga talk only to Regente. `Team Roster` is wired to Regente; the
`Project Context` fichário to Regente and every agent except Sonda, Aquarela and Formiga; the `Gemini` portal to
Aquarela.

## Install

Run on the machine where the agent CLIs run, from a Maestri terminal in Maestro mode. Maestri itself may run on another
computer (see [Maestri on a remote machine](../docs/maestri-remote.md)).

```bash
npx vibecoding-devtools team --dry-run             # preview the maestri commands
npx vibecoding-devtools team --roles-only          # create or update the global roles
npx vibecoding-devtools team --only Forja,Crivo   # only these agents, no partitura
npx vibecoding-devtools team                       # also preset, agents, ropes, notes, portal and partitura
```

`team/team.json` is the manifest the command reads. Before running any `maestri` command, also with `--dry-run`, it
checks read-only that everything the launch commands need exists, lists what is missing together and stops with exit 1:

- each CLI on `PATH` (`maestri`, `claude`, `codex`, `agy`);
- a model for each Codex and Antigravity agent: its `models` list in `team.json` is in order of preference, and the
  agent runs the first one `codex debug models` or `agy models` lists for the account (the command holds `{model}`).
  When the first choice is missing it says which model it took. Claude models are not checked, since there is no
  offline list;
- ECC in Claude Code (`claude plugin list` shows `ecc@`), because the Team Maestro role uses `/ecc:plan`.

An agent with none of its models, whose CLI is missing, or whose CLI was not chosen in the kit install (`--clis`, saved
in `~/.vibecoding-devtools/state.json`), stops the run with the others still listed. Give it a model
the account has with `--model <Agent>=<model id>` (repeatable), or add `--skip-missing` to recruit the rest of the
team without it; the partitura is then not saved, since the team is incomplete. A CLI that was not chosen cannot be
brought back with `--model`: run the kit install again with it in `--clis`.

`--only <Agent>,<Agent>` recruits just those agents, from the installed roles and this manifest, and wires them to you
and to whoever of the team is on the canvas. It checks only what they need and neither saves nor needs a partitura: this
is how Regente brings in each specialist when its first task is ready.

`--roles-only` launches nothing and needs only `maestri`. Then, before changing anything, it stops on conflicts: a role
with other text, a preset with another command or Maestro setting, an agent settings file with other content (each
replaced with `--update-roles`), and an agent you reach with another role. It writes the settings file when missing,
leaves identical roles and files alone and skips agents, notes and the portal you already reach and a partitura that
already has the name. `--dry-run` prints `write <path>` for the file and writes nothing. Then answer each agent's
startup prompts and sign in to Gemini in the portal.

### Resume after a failure

The run is safe to repeat. If a step fails midway (a recruit that errors, a lost connection), the command prints the
`maestri` error, the step it stopped at and `Run the same command again to resume`. Running the same command again
skips what exists (roles, preset, settings file, agents, notes, portal, partitura), `maestri connect` on an existing
rope prints `already connected` and exits 0, and the rest is created. A conflict or a missing prerequisite still stops
before any change.

Without the CLI, import a file of `partitura/` in the Maestri app. `Regente.maestripartitura` is the lighter start: it
opens one agent, and Regente recruits each specialist from the installed roles, so run `team --roles-only` once where
the CLIs run. `vibecoding-devtools.maestripartitura` opens the 13 agents at once; the Claude specialists and Formiga
only start after a full `team` run wrote their settings files to `~/.vibecoding-devtools/team/`. Both carry the role
prompts, the launch commands and the notes, without chat history. The `team` command always uses the current ones.

## Check

After an install, as the Maestro (Regente) or the installer:

1. `npx vibecoding-devtools team --dry-run` prints only `connect` lines: roles, preset, agents, notes, portal and
   partitura match the kit.
2. Each agent's screen shows its model and effort, and the expected mode (`auto mode on`, `Workspace [...] (Approve for
   me)` in Codex `/status`, `auto` or `accept-edits` in Antigravity).
3. Regente sends one `maestri ask --batch` with a ref to every agent asking, without changing files, for its role in
   one line, its working folder and writable project root, the first line of `Requirements` when `Project Context` is
   wired to it, and whom it reports to. Every answer matches its role and the topology above.
4. One peer exchange works, for example Vitral asks Bússola where the design system lives and relays the answer.

## Use in a project

Insert the partitura `Regente`, from the Maestri palette or as a Maestro, and let it recruit with `team --only` what
the work needs. Without it, start a terminal with the `Team Maestro` preset and role.

```bash
maestri partitura insert "Regente"               # the Maestro alone, the usual start
maestri partitura insert "vibecoding-devtools"   # the whole team at once
```

Then fill the instance block of `Requirements` with Regente. The portal keeps the browser session of the computer
running Maestri; sign in to Gemini there once.

## Update

Edit the role files or `team.json`, then run `npx vibecoding-devtools team --roles-only --update-roles` to rewrite the
installed roles that differ. A full `team --update-roles` also replaces the Maestro preset with `maestri preset set`
when its command changed, and the agents' settings files when their content changed (also
after you install or remove a Claude Code plugin, which a plain run does not report).
Maestri restarts the agents that use a rewritten role, and their chat context is lost: run it between tasks.
Agents already recruited keep the command they were launched with (the preset command applies to new terminals only).
To apply a changed command, run `maestri recruit --replace "<agent>" --command "<command>"` for that agent between
tasks, with the command from the table above and the path of the agent's settings file. Save the partitura again
with `maestri partitura update "vibecoding-devtools" <agents> --without-me` when agents, ropes or notes change, then
export it again from the Maestri app over its file in `partitura/`, and the same for `Regente`. In the file, start each
`--settings` path with `$HOME`, since the export carries the home folder of its machine. Save and export only from a
canvas that holds the team with the kit's notes (`Team Roster` matching `notes/team-roster.md`, blank `Project Context`
pages), never from a project's canvas: the partitura stores the note text.

## Known limits

- Maestri roles have no color; tier colors are listed in `Team Roster`.
- Sentinela and Crivo lose the Edit and Write tools only; the shell can still write, so read-only is role-enforced.
- Codex runs in the workspace-write sandbox without shell network by default; installs ask for approval.
- Gemini images captured through the portal are rendered pixels: no transparency, possibly below the original size.
  Downloads from the portal land on the computer running Maestri, not on the server.
