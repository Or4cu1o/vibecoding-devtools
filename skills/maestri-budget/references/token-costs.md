# What an agent costs

Measured on 2026-12-18 with Claude Code 2.1.352, Sonnet 5.5 and the Frontend Engineer role, three runs of each row:
two small related tasks (fix a function and add a test; add a second function built on it), each reported through
`maestri ask`. Every run passed its tests and reported once. Costs are Claude Code's own estimate in US dollars: use
them to compare, since no vendor says how a plan's quota weighs each kind of token.

| Task | Team 2.0.0 (default launch, high effort) | Lean launch, medium effort, terse messages |
|---|---|---|
| First task, new session | 412k in, 1,571 out, $0.270 | 56k in, 463 out, $0.044 |
| Second task, new session | 369k in, 1,544 out, $0.266 | 61k in, 553 out, $0.032 |
| Second task, same session | 295k in, 1,350 out, $0.052 | 44k in, 445 out, $0.011 |

"In" adds up every turn of the task, mostly read from the prompt cache.

## Reading the numbers

- **Startup is most of the cost.** A default session writes about 55k tokens to the cache before it does anything; a
  lean one 5k to 11k.
- **Writing to the cache cost 40 times as much as reading from it.** So a related task in the same session cost a third
  to a fifth of the same task in a new one.
- **Clearing pays off when the context is large or the next task is long.** Keeping a context costs its size times the
  turns of the next task; clearing costs one startup, worth about 200k to 500k tokens read. 50k tokens of finished work
  carried through 10 turns reach that; 10k through five turns do not.
- **A long pause loses the cache.** All these writes had a one-hour lifetime. After it, the next message writes the
  whole context again: 50k tokens then cost about what four or more lean startups do. Not timed here: it follows from
  the two prices. Clear an agent that will wait longer than that, instead of after the wait.

Clear an unrelated task's context even below the break-even: leftovers also mislead the agent. Measure again when a CLI
changes its prompt or its cache, with the same task under both setups; `claude -p --output-format json` prints the
tokens and the cost, and a resumed session reports the cost of the whole session, not of the last task.
