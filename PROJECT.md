# Roots Project Map

Roots is a public-safe, local-first AI-assisted genealogy starter kit for private family tree projects. It is designed for people who are technical enough to clone a repo and work with an AI assistant, but not interested in becoming genealogy software engineers.

## Goal

Help a user build their first family tree from what they know, or continue from an imported GEDCOM, while preserving privacy, uncertainty, sources, and human review. Tree views, workers, source packs, GEDCOM, and exports all serve the same outcome: a richer, more truthful Journey visualization that can be replayed and shared.

## Sources Of Truth

| Concern | File |
| --- | --- |
| Sample people and relationships | `data/sample-tree.js` |
| Fictional claims, sources, citations, proof gaps, and review queue | `data/sample-tree.js` |
| Active browser-local working tree | `localStorage` key `roots.localTree.v1` |
| Reversible imported-tree snapshot | `localStorage` key `roots.importedTree.v1` |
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

- Start: the first-family-tree workflow and first-session prompt.
- Journey: feature-parity Three.js globe driven by the active tree, with cast/feed/legend, inferred routes, unresolved-place review, and Sample/My tree switching.
- Tree: compact pedigree, fan chart, list, profile card, browser-local GEDCOM upload, and CRUD for people, parent-child links, marriage, residence, migration, notes, confidence, and GEDCOM-ready facts.
- Review: fictional claims, citations, contradictions, negative searches, proof gaps, and browser-local human decisions that never silently rewrite canonical facts.
- Workers: bounded research job cards that produce reviewed tree upgrade candidates.
- Sources: country/source-pack guidance for records that improve dates, places, names, relationships, residences, migrations, and confidence.
- Export: GEDCOM and GEDCOM X-style export from the current edited tree for keeping the repaired artifact portable.

## Non-Negotiables

- Local-first by default.
- Fictional sample data in the public starter.
- Real family projects should usually be private repos.
- A user can start from scratch or import GEDCOM into one active browser-local tree shared by Tree, Journey, and Export; GEDCOM remains the durable interchange format, and Journey is the primary payoff screen.
- In the static starter, `localStorage` is a working copy, not archival storage; downloaded GEDCOM or JSON is the portable backup until a project adds file-backed persistence.
- Workers do not directly mutate canonical facts.
- Preserve uncertainty, contradictions, rejected candidates, and negative searches.
