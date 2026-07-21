window.ROOTS_SAMPLE_TREE = {
  project: { name: "Sample Roots Project", subject: "Mara Ellis", privacy: "fictional sample data" },
  people: [
    { id: "mara", name: { first: "Mara", middle: null, last: "Ellis", maiden: null, marriedNames: [] }, gender: "female", birth: { date: "1992-04-18", place: "Wellington, New Zealand", lat: -41.2865, lon: 174.7762, confidence: "confirmed" }, residences: [{ date: "2026", place: "Auckland, New Zealand", lat: -36.8509, lon: 174.7645, confidence: "confirmed" }], notes: "Fictional starter person. Replace with yourself or import GEDCOM." },
    { id: "simon", name: { first: "Simon", middle: null, last: "Ellis", maiden: null, marriedNames: [] }, gender: "male", birth: { date: "1964-09-12", place: "Dunedin, New Zealand", lat: -45.8788, lon: 170.5028, confidence: "probable" }, marriage: { date: "1988-01-09", place: "Wellington, New Zealand", lat: -41.2865, lon: 174.7762, spouseId: "ana", confidence: "confirmed" }, parents: ["arthur", "rose"], notes: "Profile shows explicit genealogy fields and confidence." },
    { id: "ana", name: { first: "Ana", middle: null, last: "Rangi", maiden: "Rangi", marriedNames: ["Ellis"] }, gender: "female", birth: { date: "1966-02-02", place: "Rotorua, New Zealand", lat: -38.1368, lon: 176.2497, confidence: "confirmed" }, marriage: { date: "1988-01-09", place: "Wellington, New Zealand", lat: -41.2865, lon: 174.7762, spouseId: "simon", confidence: "confirmed" }, parents: ["emi", "lena"], notes: "Canonical surname uses birth or maiden surname when known." },
    { id: "arthur", name: { first: "Arthur", middle: null, last: "Ellis", maiden: null, marriedNames: [] }, gender: "male", birth: { date: "1934", place: "Christchurch, New Zealand", lat: -43.5321, lon: 172.6362, confidence: "probable" }, death: { date: "2011", place: "Dunedin, New Zealand", lat: -45.8788, lon: 170.5028, confidence: "probable" }, migration: { from: "Liverpool, England", fromLat: 53.4084, fromLon: -2.9916, to: "Lyttelton, New Zealand", toLat: -43.6033, toLon: 172.7208, date: "1952", confidence: "uncertain" }, notes: "Migration route is a lead until passenger or immigration records confirm it." },
    { id: "rose", name: { first: "Rose", middle: null, last: "Morgan", maiden: "Morgan", marriedNames: ["Ellis"] }, gender: "female", birth: { date: "1938", place: "Dunedin, New Zealand", lat: -45.8788, lon: 170.5028, confidence: "confirmed" }, death: { date: "2019", place: "Dunedin, New Zealand", lat: -45.8788, lon: 170.5028, confidence: "confirmed" }, notes: "Sample source trail can be replaced by real certificates or family records." },
    { id: "emi", name: { first: "Emi", middle: null, last: "Rangi", maiden: null, marriedNames: [] }, gender: "male", birth: { date: "1935", place: "Rotorua, New Zealand", lat: -38.1368, lon: 176.2497, confidence: "confirmed" }, death: { date: "2004", place: "Rotorua, New Zealand", lat: -38.1368, lon: 176.2497, confidence: "confirmed" }, notes: "Sample elder profile." },
    { id: "lena", name: { first: "Lena", middle: null, last: "de Vries", maiden: "de Vries", marriedNames: ["Rangi"] }, gender: "female", birth: { date: "1940", place: "Rotterdam, Netherlands", lat: 51.9244, lon: 4.4777, confidence: "probable" }, migration: { from: "Rotterdam, Netherlands", fromLat: 51.9244, fromLon: 4.4777, to: "Auckland, New Zealand", toLat: -36.8509, toLon: 174.7645, date: "1958", confidence: "probable" }, death: { date: "2016", place: "Rotorua, New Zealand", lat: -38.1368, lon: 176.2497, confidence: "confirmed" }, notes: "International source packs help route country-specific research." }
  ],
  relationships: [
    { type: "parent-child", parentId: "simon", childId: "mara", confidence: "confirmed" },
    { type: "parent-child", parentId: "ana", childId: "mara", confidence: "confirmed" },
    { type: "parent-child", parentId: "arthur", childId: "simon", confidence: "probable" },
    { type: "parent-child", parentId: "rose", childId: "simon", confidence: "probable" },
    { type: "parent-child", parentId: "emi", childId: "ana", confidence: "confirmed" },
    { type: "parent-child", parentId: "lena", childId: "ana", confidence: "confirmed" }
  ],
  sources: [
    { id: "src-mara-birth", title: "Fictional Wellington birth certificate", repository: "Sample family archive", sourceClass: "original", informationClass: "primary", evidenceType: "direct", reviewStatus: "accepted", privacy: "fictional public-safe fixture", derivationRoot: "fictional-registration-mara", informant: "fictional registrar" },
    { id: "src-simon-index", title: "Fictional New Zealand birth index entry", repository: "Sample civil index", sourceClass: "index", informationClass: "secondary", evidenceType: "direct", reviewStatus: "accepted", privacy: "fictional public-safe fixture", derivationRoot: "fictional-registration-simon", informant: "fictional civil index" },
    { id: "src-lena-passenger", title: "Fictional 1958 passenger-list candidate", repository: "Sample migration collection", sourceClass: "derivative", informationClass: "secondary", evidenceType: "indirect", reviewStatus: "unreviewed", privacy: "fictional public-safe fixture", derivationRoot: "fictional-passenger-list-1958", informant: "fictional shipping clerk" },
    { id: "src-lena-interview", title: "Fictional family interview: Rotterdam departure", repository: "Sample oral history", sourceClass: "family_memory", informationClass: "primary", evidenceType: "indirect", reviewStatus: "accepted", privacy: "fictional public-safe fixture", derivationRoot: "fictional-interview-lena", informant: "fictional relative" },
    { id: "src-arthur-note", title: "Fictional handwritten note naming Liverpool", repository: "Sample family archive", sourceClass: "family_memory", informationClass: "unknown", evidenceType: "indirect", reviewStatus: "accepted", privacy: "fictional public-safe fixture", derivationRoot: "fictional-arthur-note", informant: "unknown family author" }
  ],
  citations: [
    { id: "cit-mara-birth", sourceId: "src-mara-birth", locator: "sample certificate, registration 1992/0418", excerpt: "Names Mara Ellis and Wellington as place of birth." },
    { id: "cit-simon-index", sourceId: "src-simon-index", locator: "sample index, 1964", excerpt: "A Simon Ellis birth appears in the Dunedin registration district." },
    { id: "cit-lena-passenger", sourceId: "src-lena-passenger", locator: "sample passenger list, line 18", excerpt: "A Lena de Vries of a similar age arrives in Auckland in 1958." },
    { id: "cit-lena-interview", sourceId: "src-lena-interview", locator: "sample interview, answer 7", excerpt: "The family remembered Lena leaving Rotterdam for New Zealand." },
    { id: "cit-arthur-note", sourceId: "src-arthur-note", locator: "sample note, reverse", excerpt: "Arthur - Liverpool to Lyttelton, 1952." }
  ],
  claims: [
    { id: "claim-mara-birth", personId: "mara", label: "Birth in Wellington on 18 APR 1992", gedcomField: "INDI.BIRT.DATE + INDI.BIRT.PLAC", journeyGap: "Exact birth event", confidence: "confirmed", citationIds: ["cit-mara-birth"], status: "canonical", reasoning: "One fictional original/primary/direct record meets the starter proof policy." },
    { id: "claim-simon-birth", personId: "simon", label: "Birth in Dunedin on 12 SEP 1964", gedcomField: "INDI.BIRT.DATE + INDI.BIRT.PLAC", journeyGap: "Exact birth event", confidence: "probable", citationIds: ["cit-simon-index"], status: "canonical", reasoning: "The index supports a candidate registration but is not the original birth record." },
    { id: "claim-lena-migration", personId: "lena", label: "Migration from Rotterdam to Auckland in 1958", gedcomField: "INDI.IMMI.DATE + INDI.IMMI.PLAC", journeyGap: "Replace an inferred route with a sourced migration", confidence: "probable", citationIds: ["cit-lena-passenger", "cit-lena-interview"], status: "proposed", reasoning: "Two independent-looking leads agree, but the passenger identity has not been resolved against an original record." },
    { id: "claim-arthur-migration", personId: "arthur", label: "Migration from Liverpool to Lyttelton in 1952", gedcomField: "INDI.IMMI.DATE + INDI.IMMI.PLAC", journeyGap: "Resolve an uncertain route", confidence: "uncertain", citationIds: ["cit-arthur-note"], status: "conflicting", reasoning: "The note supplies a route, but no passenger record confirms the person, date, or ports." }
  ],
  reviewQueue: [
    { id: "review-lena-migration", claimId: "claim-lena-migration", priority: "high", state: "unreviewed", question: "Does the passenger candidate describe the same Lena de Vries?", acceptanceRule: "Name, age, origin, destination, and a second identity anchor agree in an original or independently derived record.", falsificationRule: "A conflicting age, family group, destination, or later record identifies another person.", nextAction: "Compare the original passenger image and arrival record with the interview anchors.", stopCondition: "Stop at a login, payment, restricted image, or unresolved same-name match." },
    { id: "review-arthur-migration", claimId: "claim-arthur-migration", priority: "high", state: "conflicting", question: "Was Liverpool the departure port, a residence, or a copied family story?", acceptanceRule: "A passenger or immigration record directly links Arthur to both endpoints and the 1952 date.", falsificationRule: "An original record names a different route or the note belongs to another Arthur Ellis.", nextAction: "Search a bounded 1951-1953 passenger window, preserving same-name rejects.", stopCondition: "Stop at payment, account access, or an ambiguous identity." },
    { id: "review-simon-birth", claimId: "claim-simon-birth", priority: "medium", state: "deferred", question: "What would upgrade Simon's probable birth to confirmed?", acceptanceRule: "Review an original/primary/direct birth record, or an independent source that supplies matching identity anchors.", falsificationRule: "The registration belongs to another Simon Ellis or disagrees on date/place.", nextAction: "Order or inspect the fictional underlying registration; keep probable until then.", stopCondition: "Payment or living-person access requires human action." }
  ],
  negativeSearches: [
    { id: "negative-arthur-1952", claimId: "claim-arthur-migration", searchedAt: "2026-07-20", source: "Fictional passenger index", query: "Arthur Ellis; Liverpool to New Zealand; 1951-1953", coverage: "Name index only; images not reviewed", result: "No uniquely identifying match", implication: "The family note remains a lead; confidence must not be upgraded.", nextAction: "Test spelling variants and inspect an original passenger collection." }
  ],
  workers: [
    { id: "worker-family-interview", title: "Prepare first family interview", state: "review", claim: "Fill missing names, maiden names, dates, places, residences, migrations, occupations, document leads, and family stories that would add Journey events.", stop: "Do not store private answers in a public repo. Export attributed testimony only into a private project.", privacy: "private by default" },
    { id: "worker-nz-bdm", title: "Upgrade New Zealand vital facts", state: "planned", claim: "Find which birth, death, and marriage records can upgrade sample tree birth, death, marriage, parent, and spouse facts.", stop: "Payment or non-historical/living-person records require human action.", privacy: "record metadata only" },
    { id: "worker-migration", title: "Resolve a Journey route", state: "blocked", claim: "Test whether Lena moved from Rotterdam to Auckland in 1958 so the Journey can show a sourced migration instead of an uncertain route.", stop: "Account-gated images, archive restrictions, or unclear same-name matches stop for review.", privacy: "candidate evidence" }
  ],
  sourcePacks: [
    { country: "New Zealand", records: ["BDM historical records", "Archives NZ", "Papers Past", "electoral rolls", "probate"], lane: "free index, paid printout, archive request" },
    { country: "Netherlands", records: ["Open Archives", "municipal civil records", "population cards", "church registers"], lane: "free API plus municipal request" },
    { country: "UK and Ireland", records: ["civil registration", "parish registers", "census", "probate", "newspapers"], lane: "free indexes, paid certificates, archive images" },
    { country: "Australia", records: ["state BDM", "Trove", "convict records", "passenger lists", "probate"], lane: "mixed public and state registry" },
    { country: "United States", records: ["census", "vital records", "naturalization", "newspapers", "Find a Grave"], lane: "state-specific, mixed public/subscription" }
  ],
  questions: [
    "What full names, nicknames, maiden names, or spelling variants do you know?",
    "Where did each person live, and in which years?",
    "Who has birth, marriage, death, immigration, military, school, church, or probate documents?",
    "Which stories are first-hand, and which were heard from someone else?",
    "Which missing date, place, relationship, residence, or migration would make the Journey replay more truthful?",
    "What family myths or contradictions should we test before they become GEDCOM facts?"
  ]
};
