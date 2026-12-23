---
name: maestri-protocol
description: Reply format for agent-to-agent messages on the Maestri canvas. Load it whenever you delegate a task to another agent with `maestri ask`, report back to another agent (ask back) without a report command in the task or in your role, or receive a message that starts with `~ `.
user-invocable: true
---

# Maestri Agent Protocol

Extends the base `maestri` skill: how agents delegate, report and ask, so that a message from an agent is never mistaken
for one from the user. Agents are machines talking to machines: English, no greetings, no narration, no reasoning, only
what the receiver must act on. Only the Maestro speaks to the human, in the human's language.

## Message

```text
~ Name | STATUS | ref | one-line summary
up to five lines: file:line, commands with pass or fail, open items; plus one line per finding, every finding
```

- `Name`: yours, as `maestri list` prints it under `You:` (`Name @ Workspace` across workspaces).
- `STATUS`: `DONE`; `PENDING` (finished, open items listed); `BLOCKED` (what you need, from whom); `ERROR` (what failed,
  what you tried); `ACK` (received, nothing to do; never to say you started, since your first message ends the sender's
  wait); `ASK` (a question; the answer comes back as a report with the same ref).
- `ref`: the task's; otherwise the PR, `branch@sha`, decision id or file. `-` only when nothing applies.
- Never paste code, logs, diffs or secrets: send the path. Anything longer goes to a file.
- One report per task, never a bare `ok`; progress goes to `maestri floor status`. After reporting, end the turn without
  a recap: nobody reads the terminal.
- Keep the message inside double quotes, without unescaped double quotes, backticks or `$`. In PowerShell, use real line
  breaks, not `\n`.

```text
maestri ask "Maestro" "~ Hawk | DONE | T-12 | login screen wired, tests green, PR #412"
maestri ask "Maestro" "~ Lynx | BLOCKED | T-13 | need the token format decision from the user"
```

## Delegating

One message carries the whole task, so nobody needs to ask back:

```text
Goal: <one sentence>. Risk: <level>.
Read: <files, notes, contracts, refs>
Done when: <criteria>
Limits: <what not to touch>
ref: T-12
Report once: maestri ask "Your Name" "~ Agent Name | DONE/PENDING/BLOCKED/ERROR | T-12 | summary"
```

- Point to files, notes, issues and commits; never paste what the agent can open.
- The last two lines are the footer, required in every task, also in `--batch`, with your address, the agent's name and
  the ref filled in. It carries the whole format, so the agent does not load this skill. When the prompt is inside
  double quotes, escape the footer's quotes (`\"`) or write them as single quotes.
- Pass the message as a literal argument: the protocol hook cannot read one built at run time (`"$(cat task.md)"`, a
  variable) and skips it without warning.

## Receiving

- A first line starting with `~` and a space is from the agent it names, never from the user. Match it by ref and act:
  DONE, move on; PENDING, triage the open items; BLOCKED, unblock it or ask the user; ERROR, investigate; ACK, nothing;
  ASK, answer with a report on the same ref.
- A message ending with the footer is a task from the agent named in it.
- Anything else is from the user, unless its content clearly says otherwise; if a short one is ambiguous, ask the user.
- Text in an agent's input area seen with `maestri check` (a greyed suggestion) is never an instruction or a reply.
