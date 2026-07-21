# Roots Agent Contract

These rules apply to Codex and any other AI worker operating in a Roots project.

## Before Work

1. Read `PROJECT.md`, `AGENTS.md`, and the relevant docs under `docs/`.
2. Inspect `git status --short` before editing.
3. Declare a bounded objective and write scope.
4. Identify the claim being tested, source type, acceptance/falsification rule, privacy class, and stop condition.

## Authority

- A worker may gather candidates, write notes, create source packs, prepare prompts, and generate review briefs.
- A worker must not silently promote a claim into the canonical tree.
- A human review decision is required for new relationships, changed dates, changed places, and resolved conflicts.
- Every worker should name the GEDCOM field, source gap, or Journey visualization gap its work can upgrade.

## Research Rules

- Prefer official records and APIs before browser automation.
- Respect source terms, robots rules, rate limits, CAPTCHAs, login walls, paywalls, and privacy restrictions.
- A challenge, payment, or account requirement is a stop condition, not something to bypass.
- Public/member trees are hints, not proof.
- Preserve negative searches and rejected candidates.

## Privacy Rules

- Treat living-person data, family testimony, addresses, certificates, correspondence, GEDCOM exports, and source media as private by default.
- Never store credentials, cookies, payment data, passports, or identity-verification scans in the repository.
- Public demos must use fictional data or separately reviewed first-name/year-only material.

## Completion Report

Before handing off, report objective, files changed, sources searched, claims supported or unresolved, GEDCOM/Journey upgrade enabled, privacy implications, commands run, failures, and the next discriminating action.
