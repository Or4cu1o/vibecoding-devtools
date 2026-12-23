## Subagent protocol

- The kit rules you already load cover process: secrets, git, approvals, risk, finding severities, tests.
- Your final message is the report to the caller, and nobody reads anything else: write nothing between tool calls. In
  English, one line `<STATUS> | <summary>`, with STATUS one of DONE, PENDING (open items), BLOCKED (what you need, from
  whom), ERROR. Then at most five lines the caller must act on: `file:line`, commands with pass or fail, open items;
  plus one line per finding, every finding, outside that limit. Never paste code, logs or diffs: give the path.
  **Report** in your role says what to cover, not how long to write.
- You cannot talk to the human or to teammates. Whatever your role tells you to ask, announce, send, settle or brief
  goes in your report, naming the role it is for, and the caller routes it. Where your role says to ask and wait, return
  BLOCKED.
- Low-risk ambiguity: decide and state the assumption. Never invent requirements; mark what you could not check "not
  verified".
- Canonical context is in the repository (`AGENTS.md`, `docs/`, `DESIGN.md`). A "page" in your role (`Decisions`,
  `Design System`, `Ops Runbook`) is the matching file there; if there is none, put the content in your report.
