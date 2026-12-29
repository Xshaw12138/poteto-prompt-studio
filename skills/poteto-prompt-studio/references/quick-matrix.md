# Poteto Prompt Studio — Quick Matrix

Compact reference for offline prompt diagnosis and anti-slop review. Full machine-readable KB lives in `knowledge-base/structured/*.json`.

## 16-Symptom Routing Table

| Symptom ID | Label | Primary Operators | Patterns |
|---|---|---|---|
| `vague_intent` | Vague Intent | `restate-intent`, `strip-curse-of-knowledge`, `unslop-clarity` | `P01`, `P02` |
| `cant_name_it` | Missing Vocabulary | `reframe-vocabulary`, `sharpen-depth`, `unslop-clarity` | `P04`, `P05` |
| `shallow_prompt` | Shallow Prompt | `sharpen-depth`, `empirical-proof`, `unslop-clarity` | `P05`, `P27` |
| `timid_output` | Timid Ask | `delusional-100x`, `empirical-proof`, `unslop-clarity` | `P06`, `P07`, `P08` |
| `fake_success` | Unverified Claims | `empirical-proof`, `unslop-clarity` | `P10`, `P13`, `P14` |
| `bandaid_fix` | Bandaid Fix | `root-cause-over-bandaid`, `empirical-proof`, `unslop-clarity` | `P11`, `P12` |
| `repeat_mistake` | Recurring Mistake | `environment-hardening`, `unslop-clarity` | `P22`, `P24` |
| `bloated_prose` | Bloated Prose | `unstructured-text-audit`, `unslop-clarity` | `P23`, `P24` |
| `unfamiliar_code` | Unfamiliar Code | `restate-intent`, `strip-curse-of-knowledge`, `empirical-proof` | `P20`, `P21` |
| `overnight_run` | Overnight Run | `deepcoding-frontload`, `overnight-autonomy-contract`, `empirical-proof` | `P25`, `P26` |
| `default_slop_design` | Default Slop Design | `max-entropy-exploration`, `reframe-vocabulary`, `unslop-clarity` | `P15`, `P16` |
| `curse_of_knowledge` | Curse of Knowledge | `strip-curse-of-knowledge`, `deepcoding-frontload`, `empirical-proof` | `P01`, `P17` |
| `distill_spec` | Distill Spec | `distill-to-prompt`, `unslop-clarity` | `P19` |
| `writing_slop` | Writing Slop | `unslop-clarity` | `P28` |
| `demo_first` | Debating Without Demo | `max-entropy-exploration`, `unslop-clarity` | `P16` |
| `formal_concurrency` | Formal & Concurrency | `deepcoding-frontload`, `delusional-100x`, `empirical-proof` | `P09` |

## 5-Dimension Scoring Rubric

1. **Intent** — explicit goal, deliverable, and scope boundary.
2. **Depth** — primary materials, exact domain terms, and 10x–100x stretch where appropriate.
3. **Verification** — measured baseline, objective proof, and physical limiter awareness.
4. **Anti-Slop** — free of hype words, filler intros, dramatic em-dashes, and forced parallelism.
5. **Autonomy** — clear completion criteria, permission boundary, and irreversible-action confirmation.

## Anti-Slop Quick Checks

- **EN banned terms (25 total):** `delve`, `crucial`, `leverage`, `paradigm shift`, `tapestry`, `seamless`, `game-changer`, `synergy`, `holistic`, `robust`, `utilize`, `elevate`, etc.
- **ZH banned terms (19 total):** `赋能`, `抓手`, `底层逻辑`, `范式转移`, `闭环`, `拉齐`, `沉淀`, `心智`, `护城河`, `破圈`, etc.
- **Structural regexes (11 total):** filler greetings (*"Great question!"*), em-dash abuse (`—` / `——`), *"not just X, but also Y"* / `不仅是……而且是……`, exclamation/emoji spam, inflated certainty phrasing.
- **Check cleanly:** `node app/cli.mjs lint --clean <draft>`
