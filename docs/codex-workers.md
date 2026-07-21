# AI Workers In Roots

Roots workers are bounded helpers. They do not silently edit the family tree or GEDCOM. Their job is to create reviewed upgrade candidates for the GEDCOM so the Journey visualization becomes more complete and trustworthy.

## Worker Brief Template

```text
Worker id:
Objective:
Write scope:
People or claim involved:
GEDCOM field or Journey gap:
Expected record or source type:
Acceptance rule:
Falsification rule:
Access lane:
Privacy class:
Stop condition:
Commands allowed:
Completion report:
```

## Suggested Worker Types

- Interview worker: prepares questions for relatives and document holders that target missing GEDCOM facts.
- Source-pack worker: maps record sources for a country or state and identifies which Journey gaps each source can hydrate.
- Import worker: imports a GEDCOM into quarantine when one exists, or reports missing dates, places, relationships, residences, migrations, and unresolved locations from the current tree.
- Proof-gap worker: finds weak claims and suggests the next discriminating record.
- Browser/API worker: uses permitted public APIs or official web workflows to gather source candidates.
- Document worker: transcribes a privately supplied certificate or photo into a review brief for specific GEDCOM fields.
- Journey worker: turns dated, sourced events into map/timeline data and reports what still blocks a richer replay.

## Stop Conditions

Stop and report when you hit CAPTCHA or bot challenge, login or account requirement, payment or order requirement, privacy restriction or living-person record, unclear same-name match, source terms that do not allow the intended automation, or a result that contradicts the current tree.

## Promotion Rule

A worker may write candidates, notes, source metadata, and review briefs. A human-reviewed change is required before updating canonical facts, relationships, dates, places, confidence, or GEDCOM exports.
