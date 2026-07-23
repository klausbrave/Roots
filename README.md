# Roots

Roots is a local-first AI-assisted genealogy starter kit. It helps you build your first family tree from what you know, import a GEDCOM if you already have one, and grow the tree from evidence rather than guesses while keeping private family data on your machine.

## See Roots in Action

[Open the live fictional demo](https://roots-navy.vercel.app/#start)

### Start with people and what you know

![Roots Start screen with a first-family-tree workflow and reusable AI prompt](assets/screenshots/roots-start.png)

### Build and refine the tree locally

![Roots Tree screen with pedigree navigation, browser-local CRUD, and a fictional profile](assets/screenshots/roots-tree.png)

### Replay the family story across generations

![Roots Journey screen with an interactive globe, chronology, and fictional sample family](assets/screenshots/roots-journey.png)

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

No account, database, or cloud service is required for the starter demo. Manual edits and imported GEDCOM trees are saved in this browser with `localStorage`; download GEDCOM or JSON from Export when you want a portable file backup.

## Start With This AI Prompt

```text
You are helping me build my first family tree in Roots.

Read PROJECT.md and AGENTS.md first. Inspect the sample tree, source packs, Journey player, and worker rules. I may be starting from scratch, or I may already have a GEDCOM file to import. Do not change canonical facts directly. Create a short plan for my first family tree session:

- who I should add first, starting with myself, parents, grandparents, and known partners or children;
- what I should ask living relatives;
- which records are most valuable for my country;
- what missing dates, places, relationships, residences, migrations, and sources would make the Journey richer;
- what would confirm, contradict, or keep each family tree claim uncertain;
- what private information must stay local.

Then help me replace the sample people with my parents and grandparents.
```

## What Roots Gives You

- A simple local app: Start, Journey, Tree, Review, Workers, Sources, Export.
- A family-tree-first operating loop: start from scratch or import GEDCOM into one active browser-local tree, inspect, research, replay, export.
- A feature-parity Three.js Journey player with cast, feed, legend, inferred routes, unresolved-place review, and playback of the same active tree used everywhere else.
- Pedigree, fan, and list TreeView modes with searchable, filterable, sortable person records, profile cards, and browser-local CRUD for people, parent links, marriage, residence, migration, notes, confidence, and GEDCOM-ready facts.
- An evidence Review queue with claims, citations, source quality, proof gaps, contradictions, negative searches, acceptance/falsification rules, and browser-local human decisions.
- Background worker cards for AI-assisted research jobs that produce tree upgrade candidates with stop conditions.
- Source-pack templates for different countries and record types that explain which fields and Journey gaps each source can improve.
- Family interview prompts so relatives can supply memories and documents.
- Browser-local GEDCOM import shared by Pedigree, Fan, List, Journey, profile editing, and Export, plus reversible Sample/My tree switching.
- Privacy rules that prevent AI workers from silently turning guesses into facts.

## Why It Exists

Family history is usually scattered across paid services, archive catalogues, civil records, family memories, old photos, and uncertain leads. AI can help with the repetitive work: planning searches, reading source policies, preparing interview questions, organizing evidence, and explaining what to do next.

Roots keeps the human in charge. A search hit is not a fact. An index is not proof. A duplicate copy is not independent evidence. Workers gather candidates and review briefs; a person decides what belongs in the family tree. The reason to do that careful work is that the Journey becomes more alive when dates, places, relationships, residences, migrations, and confidence are explicit.

## Hackathon Demo

This repo is intentionally public-safe. It uses fictional sample data and should not contain living-person records, source photos, certificates, addresses, credentials, payment data, or private family documents.

Suggested OpenAI Build Week category: **Apps for your life**.

Demo story:

1. Clone and run locally.
2. Copy the first AI prompt.
3. Add or edit the first people in Tree, or upload `examples/sample.ged` from Tree or Journey and inspect the synchronized result.
4. Use Pedigree, Fan, and List views to spot weak facts.
5. Use worker briefs to frame source orders, research tasks, and family questions.
6. Review citations, contradictions, negative searches, and proof gaps before accepting tree upgrades.
7. Download the edited GEDCOM or GEDCOM X-style JSON as the portable artifact.
8. Replay the improved births, marriages, inferred moves, migrations, residences, and deaths across the globe.

## GEDCOM Import and Journey Player

Use **Upload GEDCOM** in Tree or **Load GEDCOM** in Journey to replace the active browser-local working tree. Roots does not upload the file. It parses `INDI` and `FAM` records, including `BIRT`, `DEAT`, `RESI`, `CENS`, `IMMI`, `EMIG`, `MARR`, `DIV`, `FAMC`, and `FAMS`, then projects that one tree into Pedigree, Fan, List, profiles, Journey, and Export. Places are resolved through a starter local gazetteer; unresolved places remain visible in Journey so contributors can extend country packs.

The imported tree persists in the current browser profile. Use **Sample** and **My tree** in Journey, or **Use sample** and **Use imported tree** in Tree, to switch without discarding the saved import. Resetting the sample restores the same fictional relationship graph across Tree and Journey.

## Editing Model

The starter app is intentionally browser-only. Tree CRUD and GEDCOM import write to `localStorage` so a person can add, update, delete, or import people locally without an account or server. Those changes flow through Tree, Journey, and Export in the same session and browser profile.

For real projects, treat downloaded GEDCOM or JSON as the durable backup until you add a file-backed or Git-backed persistence layer. Workers should still produce review candidates; they should not silently mutate canonical facts.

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
examples/sample.ged         fictional GEDCOM fixture for synchronized import
docs/codex-workers.md      AI worker rules and prompts
docs/source-packs.md       country/source-pack model
docs/demo-video-script.md  three-minute demo script
docs/devpost-description.md ready-to-paste, implementation-accurate submission copy
scripts/verify-roots.mjs   static safety and integrity checks
```

## Privacy Defaults

- Keep real family projects private by default.
- Never store passwords, cookies, payment-card data, identity-verification scans, or private government IDs in the repo.
- Do not publish living-person details without explicit review and consent.
- Use generated public demo data or manually reviewed first-name/year-only material for videos.

## License

MIT.
