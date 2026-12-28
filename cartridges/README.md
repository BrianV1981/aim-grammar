# AIM Grammar Community Style Cartridges (`.aim-pack.json`)

Portable, ReDoS-safe, version-controlled style guides that replace $15–$25/seat/month SaaS team style guides with `$0/seat/yr` local JSON files (`0 B` WAN egress).

## Shipped Curated Cartridges
| Cartridge | File | Focus |
|---|---|---|
| **Engineering RFCs** | `engineering-rfcs.aim-pack.json` | Canonical tech casing (`TypeScript`, `PostgreSQL`, `WebGPU`), RFC brevity, inclusive security terms |
| **Academic APA** | `academic-apa.aim-pack.json` | APA 7th-edition scholarly phrasing, statistical notation (`ANOVA`, `IRB`, `p-value`) |
| **Plain-English Legal** | `plain-english-legal.aim-pack.json` | Replaces archaic legalese (`prior to`, `pursuant to`, `forthwith`) with clear enforceable English |
| **Punchy Creator / X** | `punchy-creator-x.aim-pack.json` | Strips corporate fluff & hype clichés for high-retention newsletters and social posts |
| **Support & Customer Ops** | `support-customer-ops.aim-pack.json` | Empathetic, non-blaming support phrasing and canonical identity/SaaS casing |

## Using in Your Repo (Zero-Server Team Governance)
Copy any `.aim-pack.json` to `.aim-grammar.pack.json` at the root of your Git repository or Obsidian vault:
- **VS Code & Obsidian:** Automatically discovered and enforced offline with `0 B` network calls.
- **Browser Extension:** Open **Settings → Dictionary, Sites & Rules → Portable Style Cartridges** and click **1-click install** from the Preset Gallery or **Import `.aim-pack.json`**.
- **Desktop Hotkey HUD:** Click **LOAD PACK** to apply team terminology across Slack, Word, Discord, and email.

## Contributing a Community Cartridge (PR Guide)
1. Copy `engineering-rfcs.aim-pack.json` to `cartridges/<your-kebab-id>.aim-pack.json`.
2. Keep `"$schema": "../schemas/aim-pack.schema.json"` and `"version": 1`.
3. Only literal strings are permitted in `dictionaryWords`, `exactCasingTerms`, and `termReplacements[].from` (no arbitrary regexes — guarantees ReDoS safety).
4. Run `npm test` to validate your cartridge against `schemas/aim-pack.schema.json` and live rule execution before opening a PR.
