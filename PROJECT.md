# Roots Project Map

Roots is a public-safe starter for private genealogy projects. It is designed for people who are technical enough to clone a repo and use Codex, but not interested in becoming genealogy software engineers.

## Goal

Help a user build a family tree from evidence while preserving privacy, uncertainty, sources, and human review.

## Sources Of Truth

| Concern | File |
| --- | --- |
| Sample people and relationships | `data/sample-tree.js` |
| App UI | `index.html`, `styles.css`, `app.js` |
| Worker operating rules | `AGENTS.md`, `docs/codex-workers.md` |
| Source-pack model | `docs/source-packs.md` |
| Safety checks | `scripts/verify-roots.mjs` |

## Local Commands

```bash
npm run verify
npm run dev
```

## Product Surfaces

- Start: setup prompt and first-session guidance.
- Tree: compact pedigree, fan chart, list, and profile card.
- Journey: feature-parity Three.js globe, cast/feed/legend, inferred routes, unresolved-place review, and local GEDCOM playback.
- Workers: background research job cards.
- Sources: country/source-pack guidance.
- Export: GEDCOM and GEDCOM X-style sample export.

## Non-Negotiables

- Local-first by default.
- Fictional sample data in the public starter.
- Real family projects should usually be private repos.
- Workers do not directly mutate canonical facts.
- Preserve uncertainty, contradictions, rejected candidates, and negative searches.

