# Devpost Description

## Inspiration

Roots began as a personal project: I wanted to understand my own family history without turning fragile memories, archive leads, and half-proven matches into a tidy but unreliable tree. The first version, MyFamilyTree, was private by design. It helped organize family records, interviews, certificates, research notes, contradictions, and open questions.

As the project grew, the bigger problem became clear. Genealogy tools often make it easy to collect names, but harder to understand why a claim is true, uncertain, rejected, or still waiting on evidence. Roots is the public-safe starter we extracted from those lessons: a local-first, AI-assisted genealogy workspace for people who want to know where they come from without surrendering privacy or accepting unsourced AI guesses.

## What it does

Roots runs locally with no account, database, or cloud service. The public demo uses fictional data. Users can explore its sample family in pedigree, fan, and searchable list views, inspect person profiles, or load a local GEDCOM directly into the Journey player. The GEDCOM stays in the browser and becomes a timeline of births, marriages, residences, migrations, deaths, inferred moves, and unresolved places on a Three.js globe.

The core idea is simple: a search hit is not a fact. Roots models claims separately from citations and sources. Its Review queue makes confidence, source quality, contradictions, proof gaps, negative searches, acceptance rules, falsification rules, and next actions visible. A reviewer can accept, reject, or defer a candidate locally without silently rewriting the canonical sample tree.

Roots also provides bounded worker briefs, country source packs, family interview prompts, GEDCOM and GEDCOM X-style exports, and project rules for AI-assisted research. Workers can plan searches, summarize candidate evidence, and identify missing proof, but a human must decide what belongs in the tree.

## How we built it

Roots grew from MyFamilyTree, a private local-first genealogy app created for a real family archive. That prototype established the deeper architecture: canonical tree data separated from generated outputs, source and citation registries, research targets, evidence records, proof warnings, privacy boundaries, reviewed evidence intake, and continuity across many agent sessions.

For Roots, we extracted a smaller public-safe slice rather than publishing private family material. The starter keeps fictional people, claims, citations, sources, negative searches, and review candidates in one inspectable sample dataset. The browser UI projects that data into Tree, Review, Workers, Sources, Journey, and Export surfaces. Review decisions use local browser storage and do not promote canonical facts.

The Journey player parses GEDCOM locally, resolves known places through a starter gazetteer, reports unresolved places, and renders family events and inferred routes with Three.js. A repository verifier checks required files, public-safety tokens, source-pack coverage, evidence-review contracts, navigation, GEDCOM fixtures, and Journey rendering hooks.

Codex helped scaffold and audit the system, design the research loop, build verification scripts, port the Journey experience, and turn lessons from the private prototype into a public utility.

## Challenges we ran into

The hardest challenge was not drawing a family tree. It was preserving trust.

Genealogy is full of tempting false certainty: duplicate online trees, copied indexes, partial dates, name variants, family memory, OCR mistakes, and records that look close but describe the wrong person. We had to keep uncertainty visible instead of smoothing it away. The Review queue therefore shows not only supporting citations but what would accept or falsify a candidate and when a worker must stop.

Privacy was another major challenge. A private family tree can contain living people, sensitive dates, photos, certificates, correspondence, and stories that should never leak into a public demo. Roots uses fictional public-safe fixtures and includes a verifier that checks for known private-project tokens.

We also had to design around real-world source access. Some records are public APIs, some are paywalled, some require archive requests, and some can only be obtained manually. Roots treats a login, payment, CAPTCHA, privacy restriction, or unclear identity as a stop condition rather than something to bypass.

## Accomplishments that we're proud of

We turned lessons from a personal family-history system into a reusable, public-safe local starter that other people can clone and adapt.

We are proud that the evidence model is now visible in the product, not only described in documentation. Roots shows where a claim came from, whether sources are original or derivative, what remains uncertain or contradictory, which searches returned no identifying result, and what a human must decide next.

We are also proud of the Journey player. A local GEDCOM becomes an explorable family story across place and time without uploading the file. Tree views help inspect the structured genealogy behind that replay, while exports keep the artifact portable.

Finally, we built the public starter with explicit privacy and verification gates. It is a working prototype of an evidence-first research loop, while remaining honest about the next features needed for a complete genealogy editor.

## What we learned

We learned that uncertainty is not a weakness in genealogy software. It is one of the most important things the software can preserve.

We learned that AI is most useful as a research assistant, not an authority. It can search, compare, summarize, extract, and suggest next steps, but humans need to decide what counts as proof, what deserves publication, and what should remain private.

We also learned that family history is more than names and dates. The most meaningful experience comes from connecting evidence to story: where people lived, what records survived, which questions remain open, and how each generation fits into a larger journey.

## What's next for Roots

The next milestone is a complete local project editor: create a blank tree, add and edit people, import GEDCOM into the shared Tree and Review model, attach private sources, and promote reviewed candidates into versioned canonical data with an audit trail. Today, the public demo provides read-only sample Tree views, local GEDCOM playback in Journey, and browser-local review decisions.

We also want guided interview capture and country-specific source packs for New Zealand, the Netherlands, the UK, Ireland, Australia, and the United States. Each pack should explain useful archives, APIs, paid and manual access lanes, and what each source can confirm or falsify.

Longer term, Roots should become an open genealogy research engine: local-first by default, evidence-first by design, AI-assisted where useful, and careful about privacy from the ground up.
