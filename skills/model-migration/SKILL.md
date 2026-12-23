---
name: model-migration
description: Moves a project's agents to a new model when the project does not call a model API - audits what the agents read for text written for older models, proposes a diff, updates model pins and verifies on real tasks. Use when the team adopts a new model or model version, or when instructions feel outdated after a model change.
---

# Model migration

Agent instructions collect lines tuned to older models: emphasis added because one under-triggered, scripts added
because one planned poorly, rules that patched one incident. Current models follow instructions closely and literally,
so that text costs context on every turn and pushes the new model the wrong way. This skill finds it, proposes a diff
and moves the pins. Risk: Low (instruction text and model pins).

## Which tool does the audit

- **The project calls a model API** (an SDK import, a model id or request parameters in code): that is code work,
  Medium risk or higher. With the `claude-api` skill run `/claude-api migrate`; without it follow the vendor's
  migration guide. Then return here for the files the agents read.
- **Claude Code with the `claude-api` skill:** run `/claude-api prompt-audit` with the target model and this project as
  the scope. It holds Anthropic's current pattern tables and per-model behavior notes; use its report and diff as the
  base for step 4, then do the steps below that it does not cover (Maestri, launch commands, pins, several readers).
- **Codex, Antigravity or no `claude-api` skill:** follow every step below; step 4 carries the pattern list.

## 0. Scope and target, without asking

State both at the top of the report and proceed; the owner corrects them by rerunning with a narrower request.

- **Scope:** the files the request names, else the whole project. Files outside it (user-level configuration) only when
  the request names them; list what you skipped and why.
- **Target model:** the one the request names, else the one the project's map or launch commands move to. Read its
  vendor migration and "what's new" pages once and write down what it fixed and what it does differently.

## 1. Inventory

List, with `wc -w`, everything that reaches an agent as text or sets its model: `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`
and their imports at every level; the project's rules, skills, commands and subagents (`.claude/`, `.agents/`,
`.agent/`); memory files; Maestri workspace roles, notes and fichário pages wired to agents; presets, launch commands
and model or effort settings. Note **who reads each file**: a file several models read loses a line only when none of
them needs it. Kit-managed files (installed by `vibecoding-devtools`) change through a kit release: report, don't edit.

## 2. Provenance

`git log --format='%h %ad %s' -- <file>` and `git blame` on the files to audit. For each emphatic or prohibitive line
ask which failure, on which model, it prevented, and whether that still happens on the target. A line nobody can justify
is suspect.

## 3. The deletion rule

For each line: **could the target model already know this?**

- **Keep** what only the author knows: product, audience, environment facts, commands, the quality bar, tool and
  process mechanics, hard judgment calls and the reasons behind constraints.
- **Candidates:** restated defaults ("be accurate"), behavior the model has unprompted (planning, thoroughness, tool
  use) and workarounds for failures the target no longer has. A constraint on behavior is tested; context is kept.

## 4. Patterns (signals are case-insensitive greps)

| Pattern | Signals | Usual action |
|---|---|---|
| Pressure language: shouting and boosters, or hedges read as permission ("try to") | `MUST\|NEVER\|ALWAYS\|CRITICAL\|IMPORTANT`, `be thorough`, `if possible` | Say it once at normal volume, with the reason |
| Over-specification: a fixed method for a judgment call | `step [0-9]`, `first,.*then`, `think step by step` | Describe the goal; keep exact scripts only for fragile operations |
| Fossils: model-version workarounds, generic "double-check", update suppressors, anti-formatting bans, phantom limits | old model names, `double-check`, `don't narrate`, `never use bullets`, `running out of context` | Remove; keep a check that names what to check |
| Prohibition clusters with no reason or policy behind them | runs of `never\|don't` | Keep those with a reason or a real constraint |
| Output choreography: fixed update cadences, word ceilings on work that must be complete | `under [0-9]+ words`, `at most [0-9]`, `every [0-9]+ (calls\|steps)` | Remove together; keep limits a destination enforces |
| Blanket writing-style rules with no scope | `concis\|brief\|terse`, `drop articles\|fragments` | Remove, or scope to one kind of text (agent messages, commits) |
| Volatile specifics: paths, versions, scores, quotas, dates with no check | version pins, `20[0-9]{2}-`, scores in rules | Verify against the repository; move to the one place that owns it |
| Contradictions and duplicates that drift | the same topic in two files | One owner file; the others point to it |
| History narratives and one-session rules | past tense, incident or PR numbers | State the current rule only |
| Approval rules scoped to a vague category | `ask before any` | Name the actions and the reason |

Re-baselining also **adds** text: one line for a documented new behavior of the target that shows up in this project's
work (for example terser writing where contracts must be complete, or acting before stating a plan where a person
watches). Add nothing preemptively.

## Keep list (binding)

Context is never cruft; length alone is never a reason. Fragile operations keep exact steps. Prohibitions against a
failure that still happens stay. Working redundancy is a refactor, not a finding. Rules on secrets, git, destructive
actions, risk levels, security, approvals and safety checks are never removed or weakened: flag them to the owner.

## 5. Report and diff

- **Report:** one row per finding: `file:line`, the quoted text, the pattern, why it is obsolete on the target,
  confidence (high: documented for the target or contradicted by the repository; medium: matches a pattern with a
  reason; low: idiom only) and the action (`remove`, `rewrite` with the new text, `move`, `add`, `flag`). Highest
  confidence first.
- **Diff:** only high and medium findings, one finding per hunk, rewrites over bare deletions where the concern is live.
  A removal includes every reference to it, and a model change includes every pin of the old id (launch commands,
  presets, maps, READMEs). Apply only when the request asked for it; otherwise present the diff on a branch.

## 6. Pins and relaunch

Launch commands, presets and the model map take the new id with the effort the map gives (`maestri preset set`). A
running agent keeps its command until relaunched between tasks: `maestri recruit --replace "<agent>" --command
"<command>"`, never mid-task. Delete memory entries that are wrong for the new model.

The session running this skill moves last, since it cannot relaunch or compact itself (in Claude Code the model cannot
run `/compact`): save the state in the ledger and the project notes, then ask the human to run `/compact` and then
`/model` with the new model, or to relaunch this agent with its new command. Compacting first keeps the switch cheap,
because the prompt cache is per model and the first turn on the new one reads the whole context again.

## 7. Verify

Every change is a hypothesis. Give each changed agent a real task that exercises the removed or added line, with the
same model, effort and task on both sides, one finding at a time when a result is contested. Compare words loaded at
start, cost per completed task and whether kept rules held (risk level, report format, git). If a cut regresses, read
the transcript, then restore the instruction in its shortest form. Rerun this skill at every model release.
