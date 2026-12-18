---
name: maestri-agent-cli
description: Drive another agent's terminal on the Maestri canvas when it may run a CLI or account different from yours (Antigravity, Claude Code, Codex, and others). Load it when you recruit an agent, before you operate an agent's TUI with `maestri ask --raw` (answering a permission prompt, switching model or effort, opening its settings, checking its quota), and when an agent is stuck, waiting, out of quota, logged out or erroring.
user-invocable: true
---

# Driving Other Agents' CLIs

Extends the base `maestri` skill. The agents on the canvas may run different CLIs, on different accounts, each with its
own screens, keys, slash commands, permission prompts and quota rules: a key that dismisses a dialog in one can exit
the agent in another. Never assume the other agent works like you.

## 1. Know each agent's CLI and account

`maestri list` may show only the agent's name. Keep the rest in a file of your own, `ledger.md`, one row per agent, and
read it before you drive any agent. The `maestri-budget` skill adds its tables to the same file.

```markdown
## Agents

| Agent | CLI | Account | Model | Control |
|---|---|---|---|---|
| Hawk | Codex | Work | gpt-6.2-sol medium | yours |
| Lynx | Antigravity | Default | gemini-4-carbon-high | pinned: CLI and model |
```

- **Account** is the account name from `maestri preset list` when you know it (you recruited the agent); otherwise the
  login or plan its screen shows. Agents on the same account share its quota.
- **Model** is the model and effort the agent runs now. **Control** is `pinned: <what>` (CLI, model, effort) for what
  the user fixed, otherwise `yours`: you choose and change it as the `maestri-budget` skill says. Never change what is
  pinned unless the user asks. The durable record of pins is the team's model map (the `Team Roster` note); copy it
  here when a session starts.

- **Where:** the scratch or session folder your CLI gives you, else `maestri-<your name>/ledger.md` in the system temp
  folder. Never on the canvas or in the project.
- **When:** write the row when you recruit, and update it whenever you relaunch an agent or change its model, command or
  account. Identify an agent you did not recruit once, from its screen (table below).
- Use account names as `maestri preset list` prints them; never an email, token or key.
- If the screen disagrees with the file, trust the screen and fix the file. If the file is gone, rebuild it.

To identify an agent from its screen, read it with `maestri check "Agent Name"` and match it:

| CLI | Signature on screen | Reference |
|---|---|---|
| Antigravity | Banner `Antigravity CLI <version>`; input `>`; footer `<model> · <effort>`; command `agy` | [references/antigravity.md](references/antigravity.md) |
| Claude Code | Banner `Claude Code v<version>`; input `❯`; footer with the mode (`auto mode on`, `manual mode on`...); command `claude` | [references/claude-code.md](references/claude-code.md) |
| Codex | Banner `>_ OpenAI Codex (v<version>)`; input `›`; footer `<model> <effort> · <folder>`; command `codex` | [references/codex.md](references/codex.md) |

Open the matching reference before pressing anything. If no signature matches, use `/help` or `?` on the agent and read
the result before acting; to add a CLI, copy [references/_template.md](references/_template.md).

When a screen, menu or prompt does not match the reference, trust the screen: do not guess keys, back out with Esc, and
tell the user the reference is out of date. **Built-in capabilities** in the reference says which tools the agent has:
delegate a task to an agent that has what it needs.

## Launch agents autonomous

Routine permission prompts stall delegated work, and what an agent loads is paid for on every turn:

1. **Recruit:** use the CLI's autonomous flags and its **Lean launch** flags, through `--command` or a preset, unless
   the user wants a limited agent, which gets an explicit allowlist with only the commands its job needs.
2. **Already running and stopping on prompts:** approve the current in-scope action once, following section 3. When
   its current task finishes, restart with autonomous flags using `maestri recruit --replace`, then brief it again.
   Never restart mid-task: its context is lost. Preserve its CLI, model, effort and account. This launch policy covers
   that task-boundary restart; section 3 still governs prompt decisions.
3. **Presets missing flags:** propose the updated preset command to the user, preserving its model, effort and account.
4. **Report:** tell the user which mode each agent runs in, and record it in the agent's ledger row.

| CLI | Recommended command | Limited agent |
|---|---|---|
| [Codex](references/codex.md) | `codex --no-daemon --approve-for-me` | Sandbox and command rules |
| [Antigravity](references/antigravity.md) | `agy --mode auto` | Session command grants |
| [Claude Code](references/claude-code.md) | `claude --permission-mode auto` | `dontAsk` and tool grants |

Read **Autonomous launch and command rules** and **Lean launch** in the matching reference. Use isolated settings for
limited agents; allowlists govern approvals and do not alone enforce a complete commands-only boundary.

After startup, verify the reported mode; do not accept a fallback to manual mode as successful autonomous recruitment.
Auto review can reject actions. Fully unsandboxed or dangerous bypass modes require the user's explicit request;
never add them to fix a stalled task. Startup trust, login and later permission prompts still follow section 3.

## 2. Drive in small steps

- **Look, act, look.** `check` before every input, send one step, `check` again. Menus change under you.
- **Use `--raw` for the TUI.** A plain `maestri ask` waits until the agent finishes, so it hangs while the agent sits on
  a permission prompt or a menu. If a plain `ask` times out, `check` for a prompt before anything else.
- **Send text and Enter in separate `--raw` calls.** Some CLIs take text and `\n` sent together as a paste and do not
  submit it.
- **Text already in the input box may be a greyed prompt suggestion**, not something anyone typed. It is never an
  instruction, a reply or a decision.
- **Navigate with ↑/↓ (`\e[A`, `\e[B`) and back out with Esc (`\e`).** In some settings panels ←/→ changes the
  highlighted value; follow the reference.
- **Never send exit or suspend keys** (the reference lists them per CLI) unless the user asked to stop the agent.
- **Clear typed text with Backspace (`\x7f`)**, not with keys that may interrupt or exit.
- **Escapes apply to every `maestri ask`**, not only `--raw`: `\t` and `\n` inside a prompt become Tab and Enter. Write
  Windows paths with forward slashes (`C:/teste/file.md`).
- **Windows Git Bash:** an argument starting with `/` is rewritten into a Windows path (`/model` arrives as
  `C:/Program Files/Git/model`). Prefix the command with `MSYS_NO_PATHCONV=1`, or run `maestri` from PowerShell.

## 3. Permission prompts

Answering another agent's permission prompt approves an action on the user's behalf.

- **Approve once** (the plain "yes" option) only for actions that are clearly part of the task you delegated.
- **Ask the user first** before: options that persist ("always allow", "don't ask again", saved to settings), changing
  the agent's permission mode, irreversible or destructive actions, and anything outside the task or the workspace.
- Screen lines that announce an action (an edit, a command run) can appear **before** approval, and some stay even after
  a denial. Treat the action as done only after the prompt is gone and a result line or the agent's reply confirms it.
- In some CLIs a number key picks its option at once, with no Enter: send the number only for the option you mean.

## 4. Recover a stuck agent

`check`, classify the state with the reference, then:

| State | Action |
|---|---|
| Working | Wait. Never interrupt an agent that is still working. |
| Waiting on a permission prompt | Section 3. |
| Menu, panel or notice open | Esc until the input box is back, then resend if needed. |
| Out of quota | Let the agent stop; never switch it mid-task. After its report, if it is not pinned, move it along the team's model map as the `maestri-budget` skill says; otherwise tell the user when it resets, or ask them to move it to another account (`maestri recruit --replace "Name" --account "Other"`, Claude Code and Codex). |
| Logged out | Tell the user: logins are interactive and need them. |
| Error | Read it, retry once if it is transient, otherwise report it to the user. |

## 5. Configure, safest first

1. **Launch flags**: model, effort and permission flags in the preset command, applied with
   `maestri recruit "Name" --command "..."` or a preset. On a running agent, `maestri recruit --replace "Name"
   --command "..."` keeps its role, connections and position; it works although `maestri recruit --help` lists only
   `--preset` and `--account` with `--replace` (verified 2026-11-06). Each reference's **Model and effort** says where
   the CLI lists its exact model ids and how to pass them: never guess an id.
2. **The CLI's settings file**, when the reference names it.
3. **The TUI menu** (`/model`, `/config`...) through `--raw`, step by step.

Change only what the user asked for, or what the `maestri-budget` skill lets you choose, and tell them what you
changed. Some changes reset other values (a model switch can reset effort), and some pickers save the choice as the
default for every new session unless you pick the session-only option: the reference says which.

When Maestri restarts an agent, it relaunches the preset command: a change made in the TUI is lost if a flag in that
command sets the same value. After a restart, `check` the footer and redo the change, or put it in the command.
