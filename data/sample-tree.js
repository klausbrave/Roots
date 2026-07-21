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
