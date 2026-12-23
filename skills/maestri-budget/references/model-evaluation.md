# Model evaluation

How to place models in the `model-tiers` tiers for a team that codes, orchestrates agents and hunts bugs. Use it only
when the environment survey shows a change the map does not cover, or when the map's review date is about three
months old (section 0 of the skill); otherwise the team's model map and the snapshot below already answer.

## Method

1. **Sources, independent only:** the model pages of [BenchLM](https://benchlm.ai/) (`/models/<slug>`, one per model)
   and [Artificial Analysis](https://artificialanalysis.ai/leaderboards/models). Leaderboard home pages show only
   composite indexes; the per-benchmark scores are on the model pages. Vendor pages and launch posts are claims.
2. **Keep only third-party rows.** BenchLM labels who ran each result: drop rows the model's own vendor reported, and
   results the vendor ran on its own harness.
3. **Only the benchmarks that match this work:**

   | Work | Benchmarks |
   |---|---|
   | Code a maintainer would merge | FrontierCode 2.0, CursorBench 4.0, FrontierSWE v2 |
   | Agent work in a terminal, orchestration | Terminal-Bench 4.x, AA AutomationBench |
   | Find and fix bugs in a codebase | Bug Hunt Bench, SWE-bench Pro, SWE-sweep (when third-party) |

   Ignore math, knowledge, chat, writing and multimodal scores.
4. **Weigh cost.** Subscription quota is spent in proportion to token cost, so between close scores the cheaper model
   lasts longer. Artificial Analysis shows cost per task.
5. **Place each model** in a tier per CLI: Deep for the best two or three, Standard for the next group, Fast for the
   cheap models that only suit mechanical work. A model weak at code goes nowhere near a builder, whatever its tier
   elsewhere.
6. **Record** the date, the sources and the scores you used in the team's model map, and update this snapshot if you
   maintain the kit.

## Snapshot (2026-12-23)

Third-party rows from the BenchLM model pages and Artificial Analysis (AA) model pages. AA now runs Terminal-Bench 4.1
and AutomationBench v1.5, and quotes cost per task for each model's top variant: compare costs within this table only.
Effort shown where the source states it.

| Model | TB 4.1 | AA TB 4.1 | FrontierCode 2.0 | FrontierSWE v2 | Bug Hunt | AA AutomationBench | AA $/task |
|---|---|---|---|---|---|---|---|
| Claude Opus 5.6 | - | 73.2 | 57.6 | - | 64.3 | 91.8 | 11.56 |
| Claude Sonnet 5.6 | - | 62.6 | 52.1 | - | - | 83.4 | 7.89 |
| Claude Fable 5.2 | 65.8 | 61.6 | 50.2 | 69.9 | 58.0 | 81.3 | 32.63 |
| Gemini 4 Neon (xhigh) | 61.2 | 65.2 | 46.2 | 62.4 | 60.4 | 89.3 | 7.52 |
| GPT-6.3 Astra | 68.2 | 66.2 | 44.1 | - | 64.7 | 82.4 | 8.06 |
| GPT-6.2 Sol | 61.5 | 60.1 | 43.8 | - | 54.7 | 68.9 | 1.14 |
| Gemini 4 Carbon (high) | 64.6 | 66.2 | 42.6 | 61.2 | 57.3 | 77.5 | 8.80 |
| Gemini 4 Hydrogen (xhigh) | 56.4 | 55.1 | 38.9 | 53.1 | 32.7 | 85.4 | 3.61 |
| Gemini Helium (xhigh) | 60.6 | 61.6 | 37.0 | 55.2 | 45.0 | 85.2 | 3.80 |
| Claude Haiku 5.5 | 40.0 | 33.3 | 28.9 | 43.8 | 21.5 | 45.9 | 2.28 |

No third-party SWE-bench Pro or SWE-sweep score exists for these models; CursorBench 4.0 has none for the new ones.

Tiers this snapshot gives, per CLI:

| Tier | Claude Code | Antigravity | Codex |
|---|---|---|---|
| Deep | Opus 5.6 | Gemini 4 Neon | GPT-6.3 Astra |
| Standard | Sonnet 5.6 | Gemini Helium (Hydrogen as reserve) | GPT-6.2 Sol |
| Fast | Haiku 5.5 | Gemini Helium low | GPT-6 Luna |

- Opus 5.6 leads the comparable scores, except Bug Hunt (GPT-6.3 Astra, 64.7 to 64.3), and costs less per task than
  Opus 5.5 did; Sonnet 5.6 writes code a maintainer would merge better than Opus 5.5 did, at two thirds of Opus 5.6's
  cost.
- Fable 5.2 has the best FrontierSWE score but costs about three times Opus 5.6 per task and scores lower elsewhere:
  an owner's choice for the Maestro, not a default.
- Neon replaces Carbon at the deep tier: better at code, bugs and agent work, for less.
- Helium finds more bugs than Hydrogen for about the same cost and is close on code: the standard builder.
- Gemini 4 Argon is weak at code: agent orchestration only, never a builder. Fast models do mechanical work only,
  always verified.
- Antigravity's Orchestrator has no independent result: trial it first.
