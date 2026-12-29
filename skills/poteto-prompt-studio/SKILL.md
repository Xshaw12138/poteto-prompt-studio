---
name: poteto-prompt-studio
description: Diagnose and upgrade rough, vague, timid, or bloated prompts into sharp, verifiable, slop-free User Prompts, System Prompts, or AGENTS.md/SKILL.md rules using Poteto Prompt Studio methodology, CLI, or MCP server.
---

# Poteto Prompt Studio Skill

Use this skill whenever you need to rewrite, sharpen, diagnose, or de-slop a prompt — whether it is a **User Prompt**, a reusable **System Prompt**, or concise **Agent Rules (`AGENTS.md` / `SKILL.md`)**.

> **Skip condition:** Do not invoke heavy rewriting for trivial one-line typo, punctuation, or formatting edits.

## 5-Step Upgrade Workflow

1. **Diagnose symptoms (16-symptom matrix)**
   Read [references/quick-matrix.md](references/quick-matrix.md) to classify the draft (e.g., `vague_intent`, `cant_name_it`, `timid_output`, `bandaid_fix`, `fake_success`, `overnight_run`, `bloated_prose`, `writing_slop`).
2. **Select minimal transformation operators (14 operators)**
   Pick only the operators matched to the detected symptoms — never pad prompts with filler.
3. **Reframe with domain vocabulary**
   Replace vague adjectives (*"smoother"*, *"cleaner"*, *"faster"*, *"more polished"*, *"高级感"*, *"丝滑"*) with precise engineering or design terms (e.g., `perceived latency`, `optimistic UI`, `progressive disclosure`, `limiter`, `invariants`, `blast radius`).
4. **Apply 3 mandatory guardrails + safety brake**
   - Anchor claims to **primary materials & objective evidence** (no bare `"build passed"`).
   - **Fix root causes**, never suppress errors or apply bandaid workarounds.
   - Match autonomy to **TRM (Task-Relevant Maturity)**: low TRM asks/verifies early; high TRM runs independently with completion criteria.
   - **Irreversible-action brake:** Always require explicit user confirmation before destructive DB ops, production deploys, force-pushes, payments, or external customer emails.
5. **Run the Anti-Slop pass**
   Strip hype words, corporate fluff, dramatic em-dashes (`—` / `——`), and forced *"not just X, but also Y"* parallelism. Preserve `{{variable}}` placeholders verbatim.

## Zero-Dependency CLI Recipes

Run directly from a clone of `poteto-prompt-studio` (requires **Node.js >= 20**, zero `npm install`):

```bash
# Upgrade a user task prompt (auto-detects zh/en)
node app/cli.mjs upgrade "Make this dashboard feel smoother and cleaner"

# Generate a reusable System Prompt or AGENTS.md rule block
node app/cli.mjs upgrade --type system --lang en "Review PRs for race conditions and bandaid fixes"
node app/cli.mjs upgrade --type agent_rules --lang en "Never skip failing tests or swallow errors"

# JSON output for scripts/pipelines
node app/cli.mjs upgrade --lang en --json "Optimize this slow export endpoint"

# Lint & mechanically clean AI-slop text (exit 1 on errors in CI)
node app/cli.mjs lint --clean "Great question! Let us delve into this crucial paradigm shift — awesome!"
node app/cli.mjs lint --fail-on-error "Draft PR description..."
```

## MCP Server Integration (Cursor / Claude Code / Windsurf / Antigravity)

Expose four tools (`upgrade_prompt`, `diagnose_prompt`, `lint_anti_slop`, `search_knowledge_base`) over stdio JSON-RPC:

```json
{
  "mcpServers": {
    "poteto-prompt-studio": {
      "command": "node",
      "args": ["/path/to/poteto-prompt-studio/app/cli.mjs", "mcp"]
    }
  }
}
```
