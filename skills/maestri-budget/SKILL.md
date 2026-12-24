---
name: maestri-budget
description: Pace the context and quota of the agents on the Maestri canvas, so every CLI's quota lasts the whole cycle and none is left unused when it resets. Load it as the Maestro at a checkpoint - start of a session, after a large delegated task finishes, before handing out a large task, or when an agent shows a limit warning - never for routine checks.
---

# Context and Quota Budget

You're the Maestro on a Maestri canvas. The agents run different CLIs on different accounts, each with its own quota
pools. A pool that runs out early stops the work; quota left at its reset is lost. Aim for every pool close to empty at
its reset, with no stop before it. You pace by choosing **who gets each task**, **which model and effort each agent
runs**, and **what each agent loads and keeps in context**. Reading quota costs tokens too: read at checkpoints, decide
from your ledger in between. How to open each screen is in the `maestri-agent-cli` references.

## 0. Environment

Survey at the start of a session, and when a CLI version, a plan or a model list changes:

1. **CLIs** installed and their versions (`claude --version`, `codex --version`, `agy --version`), and this kit. In
   Claude Code with the kit's hooks (`update-check` in its `settings.json`), a newer kit is announced when the session
   starts, so do not check yourself. In another CLI, or without the hook, compare `version` in
   `~/.vibecoding-devtools/state.json` with `npm view vibecoding-devtools version` here, never between surveys. When
   there is a newer one, tell the human in one line and recommend `npx -y vibecoding-devtools@<new> update --yes`,
   then `team --update-roles` if its release notes ask for it; never update without their OK.
2. **Plans**, read as each `maestri-agent-cli` reference says. No vendor publishes quota sizes: compare plans by the
   pace you measure (section 3), never by price.
3. **Models** each account offers (Claude Code has no list: its `--model` aliases name the latest). Only a new version
   or family counts as a change.
4. **Quotas:** every pool, as in section 2.
5. **Paid overage** already on (Antigravity `/credits`, Claude Code `/usage-credits`): tell the user once, since a pool
   that runs out then keeps going on money.

```markdown
## Environment

| CLI | Version | Account / plan | Models offered | Read at |
|---|---|---|---|---|
| Antigravity | 1.6.1 | Google AI Ultra | Neon, Carbon, Helium, Hydrogen, Orchestrator | Mon 10:12 |
```

**The model map** (the `Team Roster` note, or the project's configuration) lists per agent the model for each CLI, the
alternatives and the review date. Use it as it is. Review it with
[model-evaluation.md](references/model-evaluation.md) only when the survey shows a model it does not list, a listed
model is gone, a plan changed, or the review is more than about three months old.

## 1. Checkpoints

Never on a timer, and never while the agent you would read is working:

- **Start of a session:** every pool and every agent.
- **A large task finished** (many turns, or over half an hour): that agent's pool and context.
- **Before a large task:** the pool's row, read again only if it is more than a few hours old.
- **A limit warning**, a quota error or an agent that slows down: that pool.

## 2. Ledger

Add to the `ledger.md` that `maestri-agent-cli` keeps:

```markdown
## Pools

| Pool | Agents | Window | Left | Resets at | Read at |
|---|---|---|---|---|---|
| Antigravity / Gemini | Lynx | week | 82% | Sat 14:00 | Mon 10:12 |
| Claude Code / Default | Hawk | week | 55% | Thu 09:00 | Mon 10:12 |
```

- One row per pool and window. **Pool** names the CLI, the account and the group: two accounts are two pools.
- **Left** is the percent remaining (Claude Code shows percent used: write `100 - used`). Write times as date and time.
- You spend quota too. An agent on your account covers you with its reading; otherwise ask the user at a full
  checkpoint.

## 3. Pace and delegation

`elapsed` = 100 × time gone / window length; `used` = 100 - left; `pace` = used / elapsed. With an unknown window, or a
reading from before the last reset, do not compute: read again at the next checkpoint.

| Pace | Do |
|---|---|
| below 0.85 | quota will be left over: send it more work |
| 0.85 to 1.0 | keep going |
| above 1.0 | runs out before the reset: new work goes to other pools |
| above 1.3 | only essential work; tell the user if routing cannot fix it |

Skip the pace while less than 15% of the window has gone. With two windows (five hours and week), decide by the worse.

- **Roles come first.** An agent with a dedicated function does that function: never take its task away to save quota.
- **Volume goes to the largest pool.** Implementation, tests and exploration run by default on the CLI whose plan lasts
  longest at the measured pace; keep the Maestro's pool for coordination, security and design.
- **Pace splits the rest** of what more than one agent could do, matched to the model: mechanical work to lighter
  models, deep reasoning to the strongest. Short, focused tasks last longest.
- **Verify work from lighter models, always**, in proportion and without redoing it: read the file, rerun the count,
  read the diff, or have a main agent review the code. Only then report it.
- **Scarce pools** (a small weekly quota for one model): reserve them for the tasks that need that model.
- **A short window nearly spent:** other pools until it refreshes, without changing the weekly plan.
- **Last day of a cycle:** pull forward approved backlog into a pool that will reset with quota left. Never invent work.

## 4. Models, effort and load

You choose; the user pins the exceptions.

- **Start from the map:** its model on the CLIs the survey found, else its next alternative, within the `model-tiers`
  rule (money, authentication and security never on the fast tier).
- **Effort follows the task.** The map gives each agent the lowest effort that does its usual work. Raise it for one
  hard task (a design costly to get wrong, a fix that failed once), then go back. High effort all the time belongs only
  to the Maestro, whose mistakes multiply.
- **Load only what the work needs.** Each plugin, MCP server and skill an agent carries is paid for on every turn.
  Agents start lean: each CLI reference has the flags under **Lean launch**. When a project needs more, give it to the
  agent that uses it: copy its settings file to one named for the project, turn on that plugin (or pass
  `--mcp-config` with that server) and relaunch it with the new path. Turning on what is installed is yours;
  installing needs the user.
- **Pinned stays pinned** (`pinned: <what>` in the ledger): only the user changes it.
- **Balance by pace.** When a pool stays above 1.0 for two checkpoints, move one agent at a time, the busiest first, to
  its next choice in the map, only on a surveyed account and into a pool below pace, read again before the move. No such
  choice: keep the agent and defer the work or tell the user. Below pace is a reason to send work, not to move anyone.
- **Author and reviewer on different providers** when the map allows it.
- **Untested modes** (no independent benchmark, such as Antigravity's Orchestrator): try one real task against the map's
  model, compare result and quota spent, and adopt it only if it does as well for less.
- **Switch only between tasks**, after the report, and permanently: `maestri recruit --replace "Name" --command "<new
  command>"` keeps the node, its connections and the command across restarts; a `/model` change is lost. Then update the
  map. Never save a partitura from a project: it would copy that project's notes into the user's template. Give the user
  the new command.

## 5. Agent lifecycle

An agent costs quota for the context it drags along, and memory on the machine while it is open.

1. **Recruit when its first task is ready**, not the whole team at the start. For the kit's team,
   `npx -y vibecoding-devtools@2.4.0 team --only <Agent>,<Agent>` recruits with the installed roles, models, lean
   settings and ropes; no partitura is needed. For any other need, `maestri role create` and `maestri recruit` as the
   `maestri-manager` skill shows, with the CLI's lean launch flags.
2. **Keep the same agent for a chain of related tasks**, one right after the other: in the measurements of
   [token-costs.md](references/token-costs.md) the second task cost a third to a fifth of one in a new session.
   The prompt cache expires when idle (an hour on Claude Code), so clear an agent before a long wait, not after it.
3. **Clear as soon as a task is closed** (report accepted, findings fixed, nothing pending) unless the next task
   reuses that context: `maestri ask "Name" --raw "/clear"`, then `maestri ask "Name" --raw "\n"`, once `maestri
   check` shows it idle. No need to read its context first. When the next task continues the work and context is above
   about 60%, `/compact` instead, saying what must survive where the CLI takes text.
4. **Dismiss when the plan has no more work for it:** `maestri dismiss "Name"`. First make sure its work is committed
   and its decisions are recorded, and connect to yourself any note or portal wired only to it (`maestri connect`),
   since the CLI cannot reach it afterwards. Dismiss only agents you recruited or the user put under your care; the
   user's own terminals stay. Keep an agent whose fixes are still under review.
5. **Never** clear, compact or dismiss an agent that is working, has a prompt or menu open, or whose report has not
   arrived.

**You, the Maestro,** follow the same limit. Estimate your context at each checkpoint and between the steps of a long
task; near about 60%, finish the current atomic step, write open tasks, refs, pending reports and owner decisions to
`ledger.md` and the project notes, and stop. Compact yourself if your CLI lets you (in Claude Code the model cannot run
`/compact`), otherwise tell the user in one line and stay idle until they do. Keep tool output small: filter long
results and leave file dumps and long reads to a specialist.

## 6. Ask the user first

Paid credits (Antigravity **Use AI Credits**, extra usage), a usage-limit reset (Codex **Redeem reset**), an account the
survey did not list or a second account of the same CLI, a plan, a pinned model, or a preset.
After a full checkpoint, tell the user only what is off pace or needs their decision, one line per pool.
