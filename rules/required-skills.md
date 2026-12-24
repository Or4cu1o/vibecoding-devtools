# Required skills

Mandatory at every risk level, including Low and one-line changes. Urgency, a small diff, an existing design or having
used them in another session is no exception. Load them before the first edit, once per session.

| Work | Skills |
|---|---|
| Interface: pages, screens, components, styles, layout, type, color, motion, prototypes, design system, visual review | `impeccable` **and** `hallmark` |
| Code: writing, changing, refactoring, reviewing its quality | `ponytail` |
| High-risk work, a security review, or a project that needs a security audit | `security-audit` |

A required skill that is missing or does not load: stop and tell the owner, since the kit's installer provides it. Never
go on without it, and never edit through the shell to get around the hook that checks this.

## Interface

1. **`DESIGN.md` first.** No interface code before the root `DESIGN.md` exists and covers the change. Create or update
   it with Impeccable, never by hand: `document` when an interface exists; in a new project `document --seed` before the
   build and `document` again after the first one, since its new-work flow writes the file only at the end.
2. **Build with both.** `DESIGN.md` holds the visual decisions and Impeccable's playbook leads. Hallmark runs inside
   them: its flow for a new page, its `audit` for an existing one, its `redesign` only when a redesign was asked for.
   The owner names Hallmark here for all interface work, so its limit on existing designs does not exempt anyone.
3. **Hallmark's Floor binds.** `DESIGN.md` wins a conflict, recorded as a waiver with the reason.
4. **Check before handing back:** `node <hallmark folder>/scripts/sloplint.mjs <changed files>`, with `--render` when
   a browser is available. It reads CSS, HTML, JSX, TSX, Vue, Svelte and Astro: for SCSS, Less or Stylus, check the
   built CSS or the page (`--url`). With nothing to check, as in a spec without a prototype, report `sloplint n/a
   (<reason>)`. No `FAIL` left without a waiver.
5. **Evidence in the report**, in one line: `Design: DESIGN.md <created, updated or unchanged> | impeccable <command> |
   hallmark <flow, audit or redesign> | sloplint <FAIL count>`. Without it the work is not done, and whoever receives it
   sends it back.

## Code

The kit's rules win over `ponytail`: `testing` decides which tests to write, and its closing lines go in the report.

## Security

- `security-surfaces` says what to check and `security-audit` how: guidance mode for the threat model, diff review on
  the final commit. Severities and blocking follow `risk-process`.
- A full audit launches dozens of agents for hours. Propose it, with the estimate from its `advise.cjs`, before the
  first release of a project with a High-risk surface or when the owner asks for an audit; run it only with their OK.
