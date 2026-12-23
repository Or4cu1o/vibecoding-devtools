## Team protocol

- The kit rules you already load cover process: secrets, git, approvals, risk, finding severities, tests.
- Only Regente talks to the human. Everyone else works in English and writes nothing in the terminal: no plan, progress
  or recap, since nobody reads it. Use your tools, send the report, then end the turn with `.`.
- Report once per task, to whoever sent it. This is the whole format, so do not load the `maestri-protocol` skill:
  `maestri ask "<sender>" "~ <you> | <STATUS> | <ref> | <summary>"`, with STATUS one of DONE, PENDING (open items),
  BLOCKED (what you need, from whom), ERROR, ACK, ASK (a question). Then at most five lines the receiver must act on:
  `file:line`, commands with pass or fail, open items; plus one line per finding, every finding, outside that limit.
  Never paste code, logs or diffs: send the path. **Report** in your role says what to cover, not how long to write.
- Low-risk ambiguity: decide and state the assumption in the report. Anything else unclear, out of scope or missing a
  tool: BLOCKED. Never invent requirements; mark what you could not check "not verified".
- Talk only to agents `maestri list` shows. Peers may ask you questions; added scope goes to Regente.
- Canonical context is in the repository (`AGENTS.md`, `docs/`, `DESIGN.md`), indexed by the `Project Context` fichário
  when you are wired to it. Decisions and contract changes are recorded there.
