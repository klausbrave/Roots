# Roots

Roots is a local-first, AI-assisted genealogy starter built with Codex. It helps you build a family tree from evidence, not guesses, while keeping private family data on your machine.

## Run It

```bash
npm install
npm run verify
npm run dev
```

Open:

```text
http://127.0.0.1:8350
```

No account, database, or cloud service is required for the starter demo.

## Start With This Codex Prompt

```text
You are helping me build my private Roots genealogy project.

Read PROJECT.md and AGENTS.md first. Inspect the sample tree, source packs, and worker rules. Do not change canonical facts directly. Create a short plan for my first family-tree session:

- what family information I should enter first;
- what I should ask living relatives;
- which records are most valuable for my country;
- what would confirm, contradict, or keep each claim uncertain;
- what private information must stay local.

Then help me replace the sample people with my parents and grandparents.
```

## What Roots Gives You

- A simple local app: Start, Tree, Journey, Workers, Sources, Export.
- Pedigree, fan, and list TreeView modes with searchable, filterable, sortable person records and profile cards.
- A feature-parity Three.js Journey player with cast, feed, legend, inferred routes, unresolved-place review, and local GEDCOM playback.
- Background worker cards for Codex research jobs with stop conditions.
- Source-pack templates for different countries and record types.
- Family interview prompts so relatives can supply memories and documents.
- GEDCOM import/playback plus GEDCOM and GEDCOM X-style JSON export examples.
- Privacy rules that prevent AI workers from silently turning guesses into facts.

## Why It Exists

Family history is usually scattered across paid services, archive catalogues, civil records, family memories, old photos, and uncertain leads. AI can help with the repetitive work: planning searches, reading source policies, preparing interview questions, organizing evidence, and explaining what to do next.

Roots keeps the human in charge. A search hit is not a fact. An index is not proof. A duplicate copy is not independent evidence. Workers gather candidates and review briefs; a person decides what enters the tree.

## Hackathon Demo

This repo is intentionally public-safe. It uses fictional sample data and should not contain living-person records, source photos, certificates, addresses, credentials, payment data, or private family documents.

Suggested OpenAI Build Week category: **Apps for your life**.

Demo story:

1. Clone and run locally.
2. Copy the first Codex prompt.
3. Replace sample people or load `examples/sample.ged` in Journey.
4. Compare Pedigree, Fan, and List views.
5. Let workers create research tasks and family questions.
6. Review proof gaps before accepting claims.
7. Watch births, marriages, inferred moves, migrations, residences, and deaths play across the globe.

## GEDCOM Journey Player

Open Journey and use **Load GEDCOM** to parse a local `.ged` file in the browser. Roots does not upload the file; it builds an in-memory timeline from `INDI` and `FAM` records, including `BIRT`, `DEAT`, `RESI`, `CENS`, `IMMI`, `EMIG`, `MARR`, `DIV`, `FAMC`, and `FAMS`. Places are resolved through a starter local gazetteer; unresolved places appear in the Journey legend so contributors can extend country packs.

Try the bundled fixture:

```text
examples/sample.ged
```

## Project Structure

```text
index.html                 app shell
styles.css                 visual design
app.js                     app logic and demo rendering
data/sample-tree.js        fictional sample family and source packs
examples/sample.ged         fictional GEDCOM fixture for Journey playback
docs/codex-workers.md      worker rules and prompts
docs/source-packs.md       country/source-pack model
docs/demo-video-script.md  three-minute demo script
scripts/verify-roots.mjs   static safety and integrity checks
```

## Privacy Defaults

- Keep real family projects private by default.
- Never store passwords, cookies, payment-card data, identity-verification scans, or private government IDs in the repo.
- Do not publish living-person details without explicit review and consent.
- Use generated public demo data or manually reviewed first-name/year-only material for videos.

## License

MIT.

