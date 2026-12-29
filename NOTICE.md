# Attribution & Notices

## Unofficial Project Disclaimer

Poteto Prompt Studio is an independent, unofficial community project inspired by the public prompt-engineering methodology of Lauren Tan (`@poteto`). It is **not affiliated with, endorsed by, or sponsored by** Lauren Tan, Cursor, SpaceX SI, xAI, or any of the upstream repositories listed below.

All original prompts, principles, skills, and ideas belong to their respective authors. The distilled Markdown documents and structured JSON files under `knowledge-base/` are original summaries and operational reorganizations created for this project with attribution to the upstream sources.

## Upstream Sources (Inspected & Distilled)

The following repositories were consulted on 2026-12-28 and distilled into `knowledge-base/structured/`. Their full commit metadata is recorded in [`sources/manifest.json`](sources/manifest.json). Raw upstream mirrors are not redistributed in this repository.

| Source | Repository | Commit | License | Role |
| --- | --- | --- | --- | --- |
| `lauren-poteto-rules` | [unicodef1wn/lauren-poteto-rules](https://github.com/unicodef1wn/lauren-poteto-rules.git) | `a6f818e10785` | MIT | 8 engineering rules + positive/negative examples |
| `poteto-distilled` | [DeaglePC/poteto-distilled](https://github.com/DeaglePC/poteto-distilled.git) | `c8c88e2cb6ac` | MIT | Distilled skills, X fingerprint (N=250), Dec 6-16 deltas |
| `pstack` | [cursor/plugins](https://github.com/cursor/plugins.git) (`pstack` v0.15.51) | `3f7f415a493a` | MIT | 60 skills, 24 principles, 22 recipes |
| `poteto-how` | [poteto/how](https://github.com/poteto/how.git) | `b1ef42969ea7` | MIT | Official `/how` code-explanation subagent skill |
| `poteto-brainmaxxing` | [poteto/brainmaxxing](https://github.com/poteto/brainmaxxing.git) | `ec4d8e43dee6` | MIT | Persistent memory and reflect/ruminate/meditate skill |
| `poteto-verification-skill-example` | [poteto/verification-skill-example](https://github.com/poteto/verification-skill-example.git) | `d5abe70d0d8c` | unknown | Feature Map and verification skill example |
| `poteto-noodle` | [poteto/noodle](https://github.com/poteto/noodle.git) | `82d2921c5237` | MIT | Noodle orchestrator docs subset |
| `awesome-100x-prompts` | [songth1ef/awesome-100x-prompts](https://github.com/songth1ef/awesome-100x-prompts.git) | `cd35b248dd68` | see LICENSE file | Multilingual index of 112 `@poteto` prompts |
| `poteto-method` | [mrtransition/poteto-method](https://github.com/mrtransition/poteto-method.git) | `e0872ef25355` | MIT | Chinese operational reorganization (P1-P15) |
| `be-delusional` | [DannyMac180/skills](https://github.com/DannyMac180/skills.git) (`be-delusional`) | `02d6036780a2` | unknown | 4-step delusional prompt rewrite skill |

> **Note on unknown licenses:** `poteto/verification-skill-example` and `DannyMac180/skills` did not declare a license file at the inspected commits. Only high-level concepts were referenced during distillation; no verbatim content from those repositories is redistributed here.

## Referenced Online Sources

- [poteto.fyi](https://poteto.fyi): 39 prompts, 8 articles, 10 interviews/talks, and 14 core pages (71 Markdown pages inspected on 2026-12-28).
- [x.com/poteto](https://x.com/poteto): Public profile snapshot inspected on 2026-12-28 (login wall noted in `sources/manifest.json`).

## Original Project License

The code, documentation, UI, and distilled knowledge-base summaries in this repository are released under the [MIT License](LICENSE), Copyright (c) 2026 X_Shaw.
