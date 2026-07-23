(function () {
  const sampleTree = window.ROOTS_SAMPLE_TREE;
  const storageKey = 'roots.localTree.v1';
  const importedTreeKey = 'roots.importedTree.v1';
  let tree = loadLocalTree() || normalizeTreeModel(sampleTree);
  const app = document.getElementById('app');
  const navButtons = Array.from(document.querySelectorAll('nav button'));
  const monthNames = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  let peopleById = new Map();
  let relationshipParents = new Map();
  let selectedPersonId = tree.project?.homePerson || tree.people[0]?.id || '';
  let rootPersonId = selectedPersonId;
  let activeTreeMode = 'pedigree';
  let profileOpen = true;
  let profileMode = 'view';
  let createContext = null;
  let fanGenerations = 4;
  let listState = { query: '', filterKey: 'all', filterValue: '', sortKey: 'name', sortDir: 'asc' };
  let journeyFrame = null;
  let journeyCleanup = null;
  const reviewDecisionKey = 'roots-review-decisions-v1';
  let reviewDecisions = loadReviewDecisions();

  rebuildIndexes();

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));
  }
  function cloneData(value) {
    return JSON.parse(JSON.stringify(value || {}));
  }
  function normalizeFact(fact) {
    if (!fact || typeof fact !== 'object') return null;
    const normalized = { ...fact };
    for (const key of ['date', 'place', 'from', 'to', 'fromPlace', 'toPlace', 'confidence']) {
      if (normalized[key] == null) delete normalized[key];
      else normalized[key] = String(normalized[key]).trim();
      if (normalized[key] === '') delete normalized[key];
    }
    for (const key of ['lat', 'lon', 'fromLat', 'fromLon', 'toLat', 'toLon']) {
      if (normalized[key] === '' || normalized[key] == null) delete normalized[key];
      else {
        const value = Number(normalized[key]);
        if (Number.isFinite(value)) normalized[key] = value;
        else delete normalized[key];
      }
    }
    return Object.keys(normalized).length ? normalized : null;
  }
  function normalizeTreeModel(source) {
    const model = cloneData(source);
    model.project = model.project && typeof model.project === 'object' ? model.project : {};
    model.people = Array.isArray(model.people) ? model.people : [];
    model.relationships = Array.isArray(model.relationships) ? model.relationships : [];
    model.workers = Array.isArray(model.workers) ? model.workers : [];
    model.sourcePacks = Array.isArray(model.sourcePacks) ? model.sourcePacks : [];
    model.questions = Array.isArray(model.questions) ? model.questions : [];
    model.people = model.people.map((item, index) => {
      const normalized = { ...item };
      normalized.id = String(normalized.id || `person-${index + 1}`).trim();
      normalized.name = normalized.name && typeof normalized.name === 'object' ? normalized.name : {};
      normalized.name.first = String(normalized.name.first || '').trim();
      normalized.name.middle = normalized.name.middle ? String(normalized.name.middle).trim() : null;
      normalized.name.last = String(normalized.name.last || '').trim();
      normalized.name.maiden = normalized.name.maiden ? String(normalized.name.maiden).trim() : null;
      normalized.name.marriedNames = Array.isArray(normalized.name.marriedNames)
        ? normalized.name.marriedNames.map((name) => String(name).trim()).filter(Boolean)
        : [];
      normalized.gender = normalized.gender ? String(normalized.gender).trim() : '';
      normalized.parents = Array.isArray(normalized.parents) ? [...new Set(normalized.parents.filter(Boolean))] : [];
      normalized.birth = normalizeFact(normalized.birth);
      normalized.death = normalizeFact(normalized.death);
      normalized.marriage = normalizeFact(normalized.marriage);
      if (normalized.marriage?.spouseId) normalized.marriage.spouseId = String(normalized.marriage.spouseId).trim();
      normalized.migration = normalizeFact(normalized.migration);
      normalized.residences = Array.isArray(normalized.residences) ? normalized.residences.map(normalizeFact).filter(Boolean) : [];
      normalized.census = Array.isArray(normalized.census) ? normalized.census.map(normalizeFact).filter(Boolean) : [];
      normalized.notes = normalized.notes ? String(normalized.notes) : '';
      return normalized;
    });
    return model;
  }
  function loadLocalTree() {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return null;
      const payload = JSON.parse(raw);
      return normalizeTreeModel(payload.tree || payload);
    } catch (error) {
      console.warn('Unable to load Roots local tree.', error);
      return null;
    }
  }
  function saveLocalTree(reason = 'manual edit') {
    try {
      const payload = { version: 1, savedAt: new Date().toISOString(), reason, tree };
      localStorage.setItem(storageKey, JSON.stringify(payload));
      if (tree.project?.source === 'gedcom') localStorage.setItem(importedTreeKey, JSON.stringify(payload));
      return true;
    } catch (error) {
      console.warn('Unable to save Roots local tree.', error);
      return false;
    }
  }
  function hasLocalTree() {
    try { return Boolean(localStorage.getItem(storageKey)); } catch { return false; }
  }
  function loadImportedTree() {
    try {
      const raw = localStorage.getItem(importedTreeKey);
      if (!raw) return null;
      const payload = JSON.parse(raw);
      return normalizeTreeModel(payload.tree || payload);
    } catch (error) {
      console.warn('Unable to load the saved imported Roots tree.', error);
      return null;
    }
  }
  function hasImportedTree() {
    try { return Boolean(localStorage.getItem(importedTreeKey)); } catch { return false; }
  }
  function resetLocalTree() {
    try { localStorage.removeItem(storageKey); } catch {}
    tree = normalizeTreeModel(sampleTree);
    selectedPersonId = tree.project?.homePerson || tree.people[0]?.id || '';
    rootPersonId = selectedPersonId;
    profileMode = 'view';
    createContext = null;
    rebuildIndexes();
  }
  function activateImportedTree() {
    const imported = loadImportedTree();
    if (!imported?.people?.length) return false;
    tree = imported;
    selectedPersonId = tree.project?.homePerson || tree.people[0]?.id || '';
    rootPersonId = selectedPersonId;
    profileMode = 'view';
    createContext = null;
    rebuildIndexes();
    saveLocalTree('activated imported GEDCOM tree');
    return true;
  }
  function rebuildIndexes() {
    tree = normalizeTreeModel(tree);
    peopleById = new Map(tree.people.map((item) => [item.id, item]));
    relationshipParents = new Map();
    tree.relationships
      .filter((rel) => rel.type === 'parent-child' && peopleById.has(rel.parentId) && peopleById.has(rel.childId))
      .forEach((rel) => {
        if (!relationshipParents.has(rel.childId)) relationshipParents.set(rel.childId, []);
        relationshipParents.get(rel.childId).push(rel.parentId);
      });
    const fallbackId = tree.project?.homePerson && peopleById.has(tree.project.homePerson)
      ? tree.project.homePerson
      : tree.people[0]?.id || '';
    if (!peopleById.has(selectedPersonId)) selectedPersonId = fallbackId;
    if (!peopleById.has(rootPersonId)) rootPersonId = selectedPersonId || fallbackId;
  }
  function person(id) { return peopleById.get(id); }
  function fullName(item) {
    if (!item) return 'Unknown person';
    return [item.name.first, item.name.middle, item.name.last].filter(Boolean).join(' ');
  }
  function shortName(item) {
    if (!item) return 'Unknown';
    return [item.name.first, item.name.last].filter(Boolean).join(' ');
  }
  function initials(item) {
    const first = item?.name?.first?.[0] || '?';
    const last = item?.name?.last?.[0] || '';
    return (first + last).toUpperCase();
  }
  function parentsOf(item) {
    if (!item) return [];
    return [...new Set([...(item.parents || []), ...(relationshipParents.get(item.id) || [])])].filter((id) => peopleById.has(id));
  }
  function formatDate(value) {
    if (!value) return 'Unknown';
    const parts = String(value).split('-');
    if (parts.length === 1) return parts[0];
    const month = monthNames[Number(parts[1]) - 1] || parts[1];
    if (parts.length === 2) return `${month} ${parts[0]}`;
    return `${Number(parts[2])} ${month} ${parts[0]}`;
  }
  function yearOf(value) {
    const parsed = parseJourneyDate(value);
    return parsed?.year ?? null;
  }
  function dateSortValue(value) {
    if (!value) return Number.POSITIVE_INFINITY;
    const parsed = parseJourneyDate(value);
    return parsed ? parsed.t * 10000 : Number.POSITIVE_INFINITY;
  }
  function lifeSpan(item) {
    const birth = item?.birth?.date ? yearOf(item.birth.date) : null;
    const death = item?.death?.date ? yearOf(item.death.date) : null;
    return `${birth || 'Unknown'}-${death || 'Living'}`;
  }
  function cityOf(place) {
    return String(place || 'Unknown').split(',')[0].trim() || 'Unknown';
  }
  function setDynamicCleanups() {
    if (journeyFrame) cancelAnimationFrame(journeyFrame);
    journeyFrame = null;
    if (journeyCleanup) journeyCleanup();
    journeyCleanup = null;
  }
  function loadReviewDecisions() {
    try { return JSON.parse(localStorage.getItem(reviewDecisionKey) || '{}'); } catch { return {}; }
  }
  function saveReviewDecision(reviewId, state) {
    reviewDecisions = { ...reviewDecisions, [reviewId]: { state, decidedAt: new Date().toISOString() } };
    localStorage.setItem(reviewDecisionKey, JSON.stringify(reviewDecisions));
  }
  function sourceById(id) { return (tree.sources || []).find((source) => source.id === id); }
  function citationById(id) { return (tree.citations || []).find((citation) => citation.id === id); }
  function claimById(id) { return (tree.claims || []).find((claim) => claim.id === id); }
  function proofGapForClaim(claim) {
    const sources = (claim.citationIds || []).map(citationById).filter(Boolean).map((citation) => sourceById(citation.sourceId)).filter(Boolean);
    const independentRoots = new Set(sources.map((source) => source.derivationRoot).filter(Boolean));
    const independentInformants = new Set(sources.map((source) => source.informant).filter(Boolean));
    const qualifyingSource = sources.some((source) => source.sourceClass === 'original' && source.informationClass === 'primary' && source.evidenceType === 'direct');
    const sufficientlyIndependent = independentRoots.size >= 2 && independentInformants.size >= 2;
    if (claim.confidence !== 'confirmed') return { level: claim.confidence, message: `Confidence is ${claim.confidence}; human review is still required.` };
    if (!sources.length) return { level: 'high', message: 'Confirmed claim has no citation.' };
    if (!qualifyingSource && !sufficientlyIndependent) return { level: 'high', message: `Confirmed claim rests on ${independentRoots.size} independent evidence stream(s).` };
    return null;
  }
  function localTreeStatus() {
    if (tree.project?.source === 'gedcom') {
      return `Imported ${tree.project.fileName || tree.project.name || 'GEDCOM'} · ${tree.people.length} people · saved in this browser`;
    }
    return hasLocalTree()
      ? `Fictional sample with local edits · ${tree.people.length} people`
      : `Fictional sample tree · ${tree.people.length} people`;
  }
  function slugId(value) {
    const slug = String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 36);
    return slug || 'person';
  }
  function uniquePersonId(seed) {
    const base = slugId(seed);
    let candidate = base;
    let index = 2;
    while (peopleById.has(candidate)) {
      candidate = `${base}-${index}`;
      index += 1;
    }
    return candidate;
  }
  function csvValues(value) {
    return String(value || '').split(',').map((item) => item.trim()).filter(Boolean);
  }
  function formValue(form, name) {
    return String(new FormData(form).get(name) || '').trim();
  }
  function numberOrBlank(value) {
    const text = String(value || '').trim();
    if (!text) return '';
    const number = Number(text);
    return Number.isFinite(number) ? number : '';
  }
  function factFromForm(form, prefix) {
    const fact = normalizeFact({
      date: formValue(form, `${prefix}Date`),
      place: formValue(form, `${prefix}Place`),
      lat: numberOrBlank(formValue(form, `${prefix}Lat`)),
      lon: numberOrBlank(formValue(form, `${prefix}Lon`)),
      confidence: formValue(form, `${prefix}Confidence`) || 'user-entered'
    });
    if (!fact || (!fact.date && !fact.place && fact.lat == null && fact.lon == null)) return null;
    return fact;
  }
  function migrationFromForm(form) {
    const migration = normalizeFact({
      date: formValue(form, 'migrationDate'),
      from: formValue(form, 'migrationFrom'),
      fromLat: numberOrBlank(formValue(form, 'migrationFromLat')),
      fromLon: numberOrBlank(formValue(form, 'migrationFromLon')),
      to: formValue(form, 'migrationTo'),
      toLat: numberOrBlank(formValue(form, 'migrationToLat')),
      toLon: numberOrBlank(formValue(form, 'migrationToLon')),
      confidence: formValue(form, 'migrationConfidence') || 'user-entered'
    });
    if (!migration || (!migration.date && !migration.from && !migration.to)) return null;
    return migration;
  }
  function marriageFromForm(form, existing) {
    const marriage = factFromForm(form, 'marriage');
    const spouseId = formValue(form, 'spouseId');
    if (marriage || spouseId) {
      const next = { ...(marriage || {}), spouseId: spouseId || undefined };
      if (existing?.marriage?.divorce) next.divorce = existing.marriage.divorce;
      return next;
    }
    return null;
  }
  function parentSelectOptions(selectedId, excludeId) {
    return `<option value="">Unknown / not recorded</option>${tree.people
      .filter((item) => item.id !== excludeId)
      .map((item) => `<option value="${escapeHtml(item.id)}" ${item.id === selectedId ? 'selected' : ''}>${escapeHtml(fullName(item))}</option>`)
      .join('')}`;
  }
  function spouseSelectOptions(selectedId, excludeId) {
    return `<option value="">None recorded</option>${tree.people
      .filter((item) => item.id !== excludeId)
      .map((item) => `<option value="${escapeHtml(item.id)}" ${item.id === selectedId ? 'selected' : ''}>${escapeHtml(fullName(item))}</option>`)
      .join('')}`;
  }
  function confidenceOptions(value) {
    return ['confirmed', 'probable', 'uncertain', 'user-entered', 'needs-review']
      .map((option) => `<option value="${option}" ${option === value ? 'selected' : ''}>${option}</option>`)
      .join('');
  }
  function setParentsForChild(childId, parentIds) {
    const child = person(childId);
    if (!child) return;
    const cleanParents = [...new Set(parentIds.filter((id) => id && id !== childId && peopleById.has(id)))].slice(0, 2);
    child.parents = cleanParents;
    tree.relationships = tree.relationships.filter((rel) => !(rel.type === 'parent-child' && rel.childId === childId));
    cleanParents.forEach((parentId) => tree.relationships.push({ type: 'parent-child', parentId, childId, confidence: 'user-entered' }));
  }
  function addParentChild(parentId, childId) {
    const child = person(childId);
    if (!child || !peopleById.has(parentId) || parentId === childId) return;
    child.parents = [...new Set([...(child.parents || []), parentId])].slice(0, 2);
    if (!tree.relationships.some((rel) => rel.type === 'parent-child' && rel.parentId === parentId && rel.childId === childId)) {
      tree.relationships.push({ type: 'parent-child', parentId, childId, confidence: 'user-entered' });
    }
  }
  function personFromForm(form, existing = null) {
    const first = formValue(form, 'firstName');
    const middle = formValue(form, 'middleName');
    const last = formValue(form, 'lastName');
    const displaySeed = [first, middle, last].filter(Boolean).join(' ') || 'Unnamed person';
    const item = {
      ...(existing || {}),
      id: existing?.id || uniquePersonId(displaySeed),
      name: {
        first: first || 'Unnamed',
        middle: middle || null,
        last: last || 'Person',
        maiden: formValue(form, 'maidenName') || null,
        marriedNames: csvValues(formValue(form, 'marriedNames'))
      },
      gender: formValue(form, 'gender'),
      birth: factFromForm(form, 'birth'),
      death: factFromForm(form, 'death'),
      marriage: marriageFromForm(form, existing),
      migration: migrationFromForm(form),
      residences: factFromForm(form, 'residence') ? [factFromForm(form, 'residence')] : [],
      notes: formValue(form, 'notes')
    };
    if (existing?.census?.length) item.census = existing.census;
    return normalizeTreeModel({ people: [item], relationships: [] }).people[0];
  }
  function savePersonForm(mode) {
    const form = document.getElementById('personForm');
    if (!form) return;
    const parentIds = [formValue(form, 'parentOne'), formValue(form, 'parentTwo')].filter(Boolean);
    if (mode === 'create') {
      const item = personFromForm(form);
      tree.people.push(item);
      rebuildIndexes();
      setParentsForChild(item.id, parentIds);
      if (createContext?.childId) addParentChild(item.id, createContext.childId);
      if (createContext?.parentId) addParentChild(createContext.parentId, item.id);
      selectedPersonId = item.id;
      rootPersonId = rootPersonId || item.id;
      if (!tree.project.homePerson) tree.project.homePerson = item.id;
      profileMode = 'view';
      createContext = null;
      rebuildIndexes();
      saveLocalTree('created person');
      renderTree();
      return;
    }
    const existing = person(selectedPersonId);
    if (!existing) return;
    const item = personFromForm(form, existing);
    const index = tree.people.findIndex((candidate) => candidate.id === existing.id);
    if (index >= 0) tree.people[index] = item;
    rebuildIndexes();
    setParentsForChild(item.id, parentIds);
    profileMode = 'view';
    createContext = null;
    rebuildIndexes();
    saveLocalTree('updated person');
    renderTree();
  }
  function deleteSelectedPerson() {
    const item = person(selectedPersonId);
    if (!item) return;
    if (!confirm(`Delete ${fullName(item)} from this local tree? This removes related parent-child and marriage links.`)) return;
    tree.people = tree.people.filter((candidate) => candidate.id !== item.id);
    tree.relationships = tree.relationships.filter((rel) => rel.parentId !== item.id && rel.childId !== item.id);
    tree.people.forEach((candidate) => {
      candidate.parents = (candidate.parents || []).filter((id) => id !== item.id);
      if (candidate.marriage?.spouseId === item.id) candidate.marriage = null;
    });
    if (tree.project.homePerson === item.id) delete tree.project.homePerson;
    profileMode = 'view';
    createContext = null;
    selectedPersonId = tree.people[0]?.id || '';
    rootPersonId = selectedPersonId;
    rebuildIndexes();
    saveLocalTree('deleted person');
    renderTree();
  }
  function startCreatePerson(context = null) {
    profileMode = 'create';
    createContext = context;
    profileOpen = true;
    renderTree();
  }
  function startEditPerson() {
    profileMode = 'edit';
    createContext = null;
    profileOpen = true;
    renderTree();
  }

  const validViews = new Set(['start', 'tree', 'journey', 'review', 'workers', 'sources', 'export']);

  function setView(view, { syncUrl = true } = {}) {
    if (!validViews.has(view)) view = 'start';
    setDynamicCleanups();
    document.body.classList.remove('roots-journey-active');
    navButtons.forEach((button) => button.classList.toggle('active', button.dataset.view === view));
    app.dataset.view = view;
    if (view === 'start') renderStart();
    if (view === 'tree') renderTree();
    if (view === 'journey') renderJourney();
    if (view === 'review') renderReview();
    if (view === 'workers') renderWorkers();
    if (view === 'sources') renderSources();
    if (view === 'export') renderExport();
    if (syncUrl) history.replaceState(null, '', `${location.pathname}${location.search}#${view}`);
  }
  navButtons.forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)));
  window.addEventListener('hashchange', () => setView(location.hash.slice(1), { syncUrl: false }));

  function renderStart() {
    const prompt = 'Help me build my first family tree in Roots. Read PROJECT.md and AGENTS.md. Start from what I know or an imported GEDCOM. Plan who to add first, what to ask relatives, which records matter for my country, which claims remain uncertain, and what would improve the Journey. Keep private details local and never promote guesses as facts.';
    app.innerHTML = `
      <section class="hero">
        <div class="panel hero-copy">
          <p class="eyebrow">AI-assisted genealogy</p>
          <h2>Build your first family tree. Bring it to life.</h2>
          <p class="lede">Start with names, memories, places, and records. Explore the fictional sample or load a local GEDCOM, then turn the evidence into a journey across generations.</p>
          <div class="hero-actions">
            <button id="openTree" class="primary" type="button">Explore sample tree</button>
            <button id="openJourney" type="button">Preview Journey</button>
          </div>
          <div class="metrics-grid">
            <div class="stat"><strong>${tree.people.length}</strong><span>sample people</span></div>
            <div class="stat"><strong>${tree.sourcePacks.length}</strong><span>source packs</span></div>
            <div class="stat"><strong>${tree.workers.length}</strong><span>research workers</span></div>
          </div>
        </div>
        <div class="panel prompt-panel">
          <p class="eyebrow">First AI prompt</p>
          <pre class="prompt" id="promptText">${escapeHtml(prompt)}</pre>
          <button id="copyPrompt" class="primary">Copy prompt</button>
        </div>
      </section>
      <section class="panel operating-loop">
        <div class="section-header">
          <div>
            <p class="eyebrow">Operating model</p>
            <h2>Start with people, then deepen the evidence.</h2>
            <p class="lede compact-lede">Tree views, source packs, AI worker briefs, interviews, GEDCOM, and Journey are parts of one workflow: build a family tree with your local files and AI assistant, keep uncertainty visible, verify facts with sources, and replay the story when the data is ready.</p>
          </div>
        </div>
        <div class="loop-grid">
          <article class="loop-step"><strong>1. Start or import</strong><span>Add yourself, parents, and grandparents, or import an existing GEDCOM when you have one.</span></article>
          <article class="loop-step"><strong>2. Build the tree</strong><span>Capture names, maiden names, dates, places, relationships, residences, migrations, notes, and confidence.</span></article>
          <article class="loop-step"><strong>3. Research and verify</strong><span>Use bounded workers to prepare family questions, source searches, certificate orders, and false-positive checks.</span></article>
          <article class="loop-step"><strong>4. Replay and export</strong><span>Turn the verified tree into a Journey visualization and keep it portable with GEDCOM-compatible exports.</span></article>
        </div>
      </section>`;
    document.getElementById('openJourney').addEventListener('click', () => setView('journey'));
    document.getElementById('openTree').addEventListener('click', () => setView('tree'));
    document.getElementById('copyPrompt').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(document.getElementById('promptText').textContent);
        document.getElementById('copyPrompt').textContent = 'Copied';
      } catch {
        document.getElementById('copyPrompt').textContent = 'Select text above';
      }
    });
  }

  function setTreeMode(mode) {
    activeTreeMode = mode;
    profileOpen = mode !== 'fan';
    renderTree();
  }
  function selectPerson(id, openProfile = true) {
    if (!person(id)) return;
    selectedPersonId = id;
    profileMode = 'view';
    createContext = null;
    if (openProfile) profileOpen = true;
    renderTree();
  }
  function setTreeRoot(id) {
    if (!person(id)) return;
    rootPersonId = id;
    selectedPersonId = id;
    profileOpen = true;
    renderTree();
  }

  function renderTree() {
    app.innerHTML = `
      <section class="tree-page tree-mode-${activeTreeMode}">
        <div class="panel tree-workspace">
          <div class="section-header">
            <div>
              <p class="eyebrow">TreeView</p>
              <h2>Inspect and refine the family tree</h2>
              <p class="lede compact-lede">Use pedigree, fan, and list views to work with genealogy facts as explicit GEDCOM-compatible fields: names, dates, places, relationships, residences, confidence, and proof gaps.</p>
              <p class="save-state">${escapeHtml(localTreeStatus())}</p>
            </div>
            <div class="tree-header-actions">
              <button id="addPerson" class="primary" type="button">Add person</button>
              <label class="tree-file-button" for="treeGedcomUpload">Upload GEDCOM<input id="treeGedcomUpload" type="file" accept=".ged,.gedcom,text/plain"></label>
              <button id="treeGedcom" type="button">Download GEDCOM</button>
              ${tree.project?.source !== 'gedcom' && hasImportedTree() ? '<button id="useImportedTree" class="ghost" type="button">Use imported tree</button>' : ''}
              <button id="resetTree" class="ghost" type="button">${tree.project?.source === 'gedcom' ? 'Use sample' : 'Reset sample'}</button>
              <button id="profileToggle" class="ghost" type="button" aria-expanded="${profileOpen}">${profileOpen ? 'Hide profile' : 'Show profile'}</button>
            </div>
          </div>
          <div class="toolbar mode-tabs" role="tablist" aria-label="Tree views">
            ${['pedigree', 'fan', 'list'].map((mode) => `<button type="button" data-mode="${mode}" class="${activeTreeMode === mode ? 'active' : ''}">${mode[0].toUpperCase() + mode.slice(1)}</button>`).join('')}
          </div>
          <div id="treeCanvas" class="tree-stage" data-mode="${activeTreeMode}"></div>
        </div>
        <aside class="panel profile ${profileOpen ? '' : 'is-hidden'}" id="profile"></aside>
      </section>`;
    app.querySelectorAll('[data-mode]').forEach((button) => button.addEventListener('click', () => setTreeMode(button.dataset.mode)));
    document.getElementById('addPerson').addEventListener('click', () => startCreatePerson());
    document.getElementById('treeGedcomUpload').addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      if (file) await importGedcomFile(file, () => renderTree());
      event.target.value = '';
    });
    document.getElementById('treeGedcom').addEventListener('click', () => download('roots-local-tree.ged', buildGedcom(), 'text/plain'));
    document.getElementById('useImportedTree')?.addEventListener('click', () => {
      if (!activateImportedTree()) return;
      renderTree();
    });
    document.getElementById('resetTree').addEventListener('click', () => {
      const message = tree.project?.source === 'gedcom'
        ? 'Switch to the fictional sample tree? Your imported tree will stay saved in this browser.'
        : 'Reset the browser-local Roots tree back to the fictional sample data?';
      if (!confirm(message)) return;
      resetLocalTree();
      renderTree();
    });
    document.getElementById('profileToggle').addEventListener('click', () => {
      profileOpen = !profileOpen;
      renderTree();
    });
    if (activeTreeMode === 'pedigree') renderPedigree();
    if (activeTreeMode === 'fan') renderFan();
    if (activeTreeMode === 'list') renderList();
    renderProfile();
  }

  function deepestGeneration(id, depth) {
    const item = person(id);
    if (!item) return depth;
    const parents = parentsOf(item);
    return Math.max(deepestGeneration(parents[0], depth + 1), deepestGeneration(parents[1], depth + 1));
  }
  function buildAncestorNode(id, generation, maxGenerations, childId, role) {
    if (generation >= maxGenerations) return null;
    const item = person(id);
    if (item) {
      const parents = parentsOf(item);
      return {
        type: 'person',
        id,
        key: id,
        generation,
        father: buildAncestorNode(parents[0], generation + 1, maxGenerations, id, 'father'),
        mother: buildAncestorNode(parents[1], generation + 1, maxGenerations, id, 'mother')
      };
    }
    if (childId) return { type: 'gap', key: `gap-${childId}-${role}-${generation}`, generation, role, childId, father: null, mother: null };
    return null;
  }
  function assignRows(root) {
    let nextRow = 0;
    function walk(node) {
      if (!node) return;
      walk(node.father);
      walk(node.mother);
      const rows = [node.father, node.mother].filter(Boolean).map((parent) => parent.row);
      node.row = rows.length ? rows.reduce((sum, row) => sum + row, 0) / rows.length : nextRow++;
    }
    walk(root);
    return nextRow;
  }
  function collectNodes(root) {
    const out = [];
    function walk(node) {
      if (!node) return;
      out.push(node);
      walk(node.father);
      walk(node.mother);
    }
    walk(root);
    return out;
  }
  function generationLabel(index) {
    return ['You', 'Parents', 'Grandparents', 'Great-grandparents', '2x great-grandparents', '3x great-grandparents', '4x great-grandparents'][index] || `${index} generations back`;
  }
  function roleLabel(role) {
    if (role === 'mother') return 'Mother';
    if (role === 'father') return 'Father';
    if (role === 'parent') return 'Parent';
    if (role === 'child') return 'Child';
    return 'Ancestor';
  }
  function pedigreeCard(node) {
    if (node.type === 'gap') {
      const child = person(node.childId);
      return `<article class="pedigree-card research-gap" data-gap="${escapeHtml(node.key)}" data-gap-child="${escapeHtml(node.childId)}" data-gap-role="${escapeHtml(node.role)}">
        <div class="avatar">?</div>
        <div class="card-text"><strong>${roleLabel(node.role)} of ${escapeHtml(shortName(child))}</strong><span>research gap</span></div>
      </article>`;
    }
    const item = person(node.id);
    return `<article class="pedigree-card ${selectedPersonId === node.id ? 'selected' : ''}" data-person="${escapeHtml(node.id)}">
      <div class="avatar">${escapeHtml(initials(item))}</div>
      <div class="card-text"><strong>${escapeHtml(shortName(item))}</strong><span>${escapeHtml(lifeSpan(item))}</span></div>
    </article>`;
  }
  function renderPedigree() {
    const stage = document.getElementById('treeCanvas');
    const depth = deepestGeneration(rootPersonId, 0);
    const maxGenerations = Math.min(Math.max(depth, 3), 5);
    const root = buildAncestorNode(rootPersonId, 0, maxGenerations, null, null);
    const rowCount = Math.max(1, assignRows(root));
    const nodes = collectNodes(root);
    const cardW = 148;
    const cardH = 46;
    const colGap = 32;
    const rowH = 50;
    const top = 44;
    const left = 12;
    const width = left * 2 + maxGenerations * cardW + (maxGenerations - 1) * colGap;
    const height = top + rowCount * rowH + 22;
    const pos = (node) => ({ x: left + node.generation * (cardW + colGap), y: top + node.row * rowH });
    const wires = [];
    nodes.forEach((node) => {
      [node.father, node.mother].filter(Boolean).forEach((parent) => {
        const a = pos(node);
        const b = pos(parent);
        const x1 = a.x + cardW;
        const y1 = a.y + cardH / 2;
        const x2 = b.x;
        const y2 = b.y + cardH / 2;
        const midX = x1 + (x2 - x1) / 2;
        wires.push(`<path class="wire ${parent.type === 'gap' ? 'wire-gap' : ''}" d="M ${x1} ${y1} H ${midX} V ${y2} H ${x2}" />`);
      });
    });
    const labels = Array.from({ length: maxGenerations }, (_, index) => `<div class="generation-label" style="left:${left + index * (cardW + colGap)}px; width:${cardW}px">${escapeHtml(generationLabel(index))}</div>`).join('');
    const cards = nodes.map((node) => {
      const p = pos(node);
      return `<div class="pedigree-slot" style="left:${p.x}px; top:${p.y}px; width:${cardW}px">${pedigreeCard(node)}</div>`;
    }).join('');
    stage.innerHTML = `<div class="pedigree-scroll" tabindex="0" role="region" aria-label="Pedigree chart. Scroll horizontally and vertically to explore generations."><div class="pedigree-chart" style="width:${width}px; height:${height}px"><div class="pedigree-headings" style="width:${width}px">${labels}</div><svg class="pedigree-wires" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">${wires.join('')}</svg>${cards}</div></div>`;
    bindPersonCards();
    bindResearchGaps();
  }

  function polarPoint(cx, cy, radius, degrees) {
    const radians = degrees * Math.PI / 180;
    return { x: cx + Math.cos(radians) * radius, y: cy + Math.sin(radians) * radius };
  }
  function fanSectorPath(cx, cy, r0, r1, startAngle, endAngle) {
    const outerStart = polarPoint(cx, cy, r1, startAngle);
    const outerEnd = polarPoint(cx, cy, r1, endAngle);
    const innerEnd = polarPoint(cx, cy, r0, endAngle);
    const innerStart = polarPoint(cx, cy, r0, startAngle);
    const largeArc = endAngle - startAngle > 180 ? 1 : 0;
    return ['M', outerStart.x.toFixed(2), outerStart.y.toFixed(2), 'A', r1, r1, 0, largeArc, 1, outerEnd.x.toFixed(2), outerEnd.y.toFixed(2), 'L', innerEnd.x.toFixed(2), innerEnd.y.toFixed(2), 'A', r0, r0, 0, largeArc, 0, innerStart.x.toFixed(2), innerStart.y.toFixed(2), 'Z'].join(' ');
  }
  function fanLineClass(midAngle) {
    if (midAngle < 225) return 'fan-line-green';
    if (midAngle < 270) return 'fan-line-blue';
    if (midAngle < 315) return 'fan-line-gold';
    return 'fan-line-red';
  }
  function collectFanSectors(root, maxGenerations) {
    const out = [];
    function walk(node, generation, startAngle, endAngle) {
      if (!node || generation >= maxGenerations) return;
      out.push({ node, generation, startAngle, endAngle });
      if (generation + 1 >= maxGenerations) return;
      const mid = (startAngle + endAngle) / 2;
      walk(node.father, generation + 1, startAngle, mid);
      walk(node.mother, generation + 1, mid, endAngle);
    }
    walk(root?.father, 1, 180, 270);
    walk(root?.mother, 1, 270, 360);
    return out;
  }
  function truncateLabel(text, max) {
    const value = String(text || '');
    return value.length > max ? `${value.slice(0, Math.max(1, max - 3))}...` : value;
  }
  function splitFanName(item, generation, span) {
    const name = item ? shortName(item) : 'Unknown';
    const max = span < 9 || generation >= 5 ? 12 : generation >= 4 ? 15 : 20;
    if (name.length <= max) return [name];
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length > 1) return [truncateLabel(parts[0], max), truncateLabel(parts.slice(1).join(' '), max)];
    return [truncateLabel(name, max)];
  }
  function fanLabelLines(node, span, compact) {
    if (node.type === 'gap') {
      const role = String(roleLabel(node.role)).toLowerCase();
      return [{ text: `Add ${role}`, kind: 'name' }, { text: 'research gap', kind: 'dates' }];
    }
    const item = person(node.id);
    const lines = compact
      ? [{ text: truncateLabel(shortName(item), 13), kind: 'name' }]
      : splitFanName(item, node.generation, span).map((text) => ({ text, kind: 'name' }));
    lines.push({ text: truncateLabel(lifeSpan(item), compact ? 12 : 18), kind: 'dates' });
    return lines;
  }
  function fanRotation(angle) {
    let rotation = angle + 90;
    if (rotation > 270) rotation -= 360;
    return rotation;
  }
  function appendFanLabel(svg, slot, cx, cy, r0, r1, compact) {
    const span = slot.endAngle - slot.startAngle;
    if (span < 3.5) return;
    const mid = (slot.startAngle + slot.endAngle) / 2;
    const rMid = (r0 + r1) / 2;
    const point = polarPoint(cx, cy, rMid, mid);
    const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    label.setAttribute('class', `fan-label ${slot.node.type} gen-${slot.generation}`);
    label.setAttribute('x', point.x.toFixed(2));
    label.setAttribute('y', point.y.toFixed(2));
    label.setAttribute('transform', `rotate(${fanRotation(mid).toFixed(2)} ${point.x.toFixed(2)} ${point.y.toFixed(2)})`);
    const lines = fanLabelLines(slot.node, span, compact);
    const lineHeight = compact ? 9 : slot.generation >= 4 ? 10 : 12;
    const startDy = -((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, index) => {
      const tspan = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
      tspan.setAttribute('x', point.x.toFixed(2));
      tspan.setAttribute('dy', `${index === 0 ? startDy : lineHeight}px`);
      tspan.setAttribute('class', line.kind);
      tspan.textContent = line.text;
      label.appendChild(tspan);
    });
    svg.appendChild(label);
  }
  function renderFan() {
    const stage = document.getElementById('treeCanvas');
    const maxGenerations = Math.min(7, Math.max(4, fanGenerations));
    const root = buildAncestorNode(rootPersonId, 0, maxGenerations, null, null);
    const sectors = collectFanSectors(root, maxGenerations);
    const availableW = Math.max(320, stage.clientWidth || window.innerWidth || 960);
    const compact = availableW < 720;
    const chartW = compact ? 680 : Math.max(820, Math.min(1180, availableW - 10));
    const ancestorRings = maxGenerations - 1;
    const innerR = compact ? 66 : 74;
    const ringW = compact ? 58 : Math.min(90, Math.max(64, (chartW * 0.42 - innerR) / ancestorRings));
    const outerR = innerR + ancestorRings * ringW;
    const cx = chartW / 2;
    const cy = outerR + (compact ? 72 : 82);
    const chartH = cy + innerR + 34;
    stage.innerHTML = `
      <div class="fan-controls">
        <button class="fan-settings" type="button" aria-label="Fan settings">Fan settings</button>
        <div class="fan-generation-control" aria-label="Generations shown"><span>Generations shown</span>${[4, 5, 6, 7].map((generation) => `<button type="button" data-fan-gens="${generation}" class="${generation === maxGenerations ? 'on' : ''}">${generation}</button>`).join('')}</div>
      </div>
      <div class="fan-scroll" tabindex="0" aria-label="Fan chart"><svg class="fan-svg ${compact ? 'fan-compact' : ''}" width="${chartW}" height="${chartH}" viewBox="0 0 ${chartW} ${chartH}" role="img" aria-label="Ancestor fan chart"></svg></div>`;
    stage.querySelectorAll('[data-fan-gens]').forEach((button) => button.addEventListener('click', () => {
      fanGenerations = Number(button.dataset.fanGens);
      renderTree();
    }));
    const svg = stage.querySelector('.fan-svg');
    sectors.forEach((slot) => {
      const r0 = innerR + (slot.generation - 1) * ringW;
      const r1 = innerR + slot.generation * ringW;
      const mid = (slot.startAngle + slot.endAngle) / 2;
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.dataset.person = slot.node.type === 'person' ? slot.node.id : '';
      path.setAttribute('class', `fan-sector ${fanLineClass(mid)} ${slot.node.type === 'gap' ? 'gap' : ''} ${slot.node.id === selectedPersonId ? 'selected' : ''}`);
      path.setAttribute('d', fanSectorPath(cx, cy, r0, r1, slot.startAngle, slot.endAngle));
      if (slot.node.type === 'person') path.addEventListener('click', () => selectPerson(slot.node.id));
      if (slot.node.type === 'gap') path.addEventListener('click', () => startCreatePerson({ childId: slot.node.childId, role: slot.node.role }));
      svg.appendChild(path);
    });
    sectors.forEach((slot) => {
      const r0 = innerR + (slot.generation - 1) * ringW;
      const r1 = innerR + slot.generation * ringW;
      appendFanLabel(svg, slot, cx, cy, r0, r1, compact);
    });
    const rootItem = person(rootPersonId);
    const center = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    center.dataset.person = rootPersonId;
    center.setAttribute('class', `fan-center ${selectedPersonId === rootPersonId ? 'selected' : ''}`);
    center.addEventListener('click', () => selectPerson(rootPersonId));
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', cx);
    circle.setAttribute('cy', cy);
    circle.setAttribute('r', innerR - 12);
    center.appendChild(circle);
    const nameParts = shortName(rootItem).split(/\s+/).filter(Boolean);
    const centerLines = nameParts.length > 1 ? [truncateLabel(nameParts[0], 13), truncateLabel(nameParts.slice(1).join(' '), 13)] : [truncateLabel(nameParts[0] || 'Unknown', 13)];
    centerLines.forEach((line, index) => {
      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('x', cx);
      text.setAttribute('y', cy + (centerLines.length === 1 ? -8 : -16 + index * 13));
      text.setAttribute('class', 'name');
      text.textContent = line;
      center.appendChild(text);
    });
    const dates = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    dates.setAttribute('x', cx);
    dates.setAttribute('y', cy + 18);
    dates.setAttribute('class', 'dates');
    dates.textContent = truncateLabel(lifeSpan(rootItem), 16);
    center.appendChild(dates);
    svg.appendChild(center);
  }

  function personField(item, key) {
    if (key === 'name') return fullName(item);
    if (key === 'birthDate') return item.birth?.date || '';
    if (key === 'birthPlace') return item.birth?.place || '';
    if (key === 'birthCity') return cityOf(item.birth?.place);
    if (key === 'deathDate') return item.death?.date || '';
    if (key === 'deathPlace') return item.death?.place || '';
    if (key === 'marriageDate') return item.marriage?.date || '';
    if (key === 'marriagePlace') return item.marriage?.place || '';
    if (key === 'confidence') return item.birth?.confidence || 'uncertain';
    return '';
  }
  function filteredPeople() {
    const query = listState.query.trim().toLowerCase();
    const filterValue = listState.filterValue.trim().toLowerCase();
    return tree.people.filter((item) => {
      const haystack = [fullName(item), item.birth?.place, item.death?.place, item.marriage?.place, item.name.maiden, ...(item.name.marriedNames || [])].filter(Boolean).join(' ').toLowerCase();
      if (query && !haystack.includes(query)) return false;
      if (listState.filterKey !== 'all' && filterValue) {
        const value = String(personField(item, listState.filterKey)).toLowerCase();
        if (!value.includes(filterValue)) return false;
      }
      return true;
    }).sort((a, b) => {
      const dir = listState.sortDir === 'desc' ? -1 : 1;
      const key = listState.sortKey;
      const av = key.endsWith('Date') ? dateSortValue(personField(a, key)) : String(personField(a, key)).toLowerCase();
      const bv = key.endsWith('Date') ? dateSortValue(personField(b, key)) : String(personField(b, key)).toLowerCase();
      if (av < bv) return -1 * dir;
      if (av > bv) return 1 * dir;
      return fullName(a).localeCompare(fullName(b));
    });
  }
  function renderList() {
    const stage = document.getElementById('treeCanvas');
    const rows = filteredPeople();
    stage.innerHTML = `
      <div class="list-toolbar">
        <label><span>Search</span><input class="search" id="personSearch" value="${escapeHtml(listState.query)}" placeholder="Name, maiden name, place"></label>
        <label><span>Filter</span><select id="filterKey">
          ${[
            ['all', 'No filter'], ['birthCity', 'Birth city'], ['birthPlace', 'Birth place'], ['birthDate', 'Birth date'], ['deathPlace', 'Death place'], ['marriagePlace', 'Marriage place'], ['confidence', 'Confidence']
          ].map(([value, label]) => `<option value="${value}" ${listState.filterKey === value ? 'selected' : ''}>${label}</option>`).join('')}
        </select></label>
        <label><span>Value</span><input id="filterValue" value="${escapeHtml(listState.filterValue)}" placeholder="e.g. Dunedin"></label>
        <label><span>Sort</span><select id="sortKey">
          ${[
            ['name', 'Name'], ['birthDate', 'Birth date'], ['birthPlace', 'Birth place'], ['deathDate', 'Death date'], ['deathPlace', 'Death place'], ['marriageDate', 'Marriage date'], ['marriagePlace', 'Marriage place']
          ].map(([value, label]) => `<option value="${value}" ${listState.sortKey === value ? 'selected' : ''}>${label}</option>`).join('')}
        </select></label>
        <button id="sortDir" type="button" class="ghost">${listState.sortDir === 'asc' ? 'Ascending' : 'Descending'}</button>
      </div>
      <div class="list-count">${rows.length} people shown</div>
      <div class="table-scroll"><table class="list-table"><thead><tr>
        ${[
          ['name', 'Name'], ['birthDate', 'Birth date'], ['birthPlace', 'Birth place'], ['deathDate', 'Death date'], ['deathPlace', 'Death place'], ['marriageDate', 'Marriage date'], ['marriagePlace', 'Marriage place'], ['confidence', 'Evidence']
        ].map(([key, label]) => `<th><button type="button" data-sort="${key}">${label}${listState.sortKey === key ? (listState.sortDir === 'asc' ? ' ^' : ' v') : ''}</button></th>`).join('')}
      </tr></thead><tbody>
        ${rows.map((item) => `<tr data-person="${escapeHtml(item.id)}"><td><strong>${escapeHtml(fullName(item))}</strong><span>${escapeHtml(item.name.maiden ? `nee ${item.name.maiden}` : '')}</span></td><td>${escapeHtml(formatDate(item.birth?.date))}</td><td>${escapeHtml(item.birth?.place || 'Unknown')}</td><td>${escapeHtml(formatDate(item.death?.date))}</td><td>${escapeHtml(item.death?.place || 'Unknown')}</td><td>${escapeHtml(formatDate(item.marriage?.date))}</td><td>${escapeHtml(item.marriage?.place || 'None recorded')}</td><td><span class="badge ${item.birth?.confidence === 'confirmed' ? 'good' : 'warn'}">${escapeHtml(item.birth?.confidence || 'uncertain')}</span></td></tr>`).join('')}
      </tbody></table></div>
      <div class="mobile-list">${rows.map((item) => `<article class="person-row-card" data-person="${escapeHtml(item.id)}"><h3>${escapeHtml(fullName(item))}</h3><dl><dt>Birth date</dt><dd>${escapeHtml(formatDate(item.birth?.date))}</dd><dt>Birth place</dt><dd>${escapeHtml(item.birth?.place || 'Unknown')}</dd><dt>Death date</dt><dd>${escapeHtml(formatDate(item.death?.date))}</dd><dt>Death place</dt><dd>${escapeHtml(item.death?.place || 'Unknown')}</dd><dt>Marriage</dt><dd>${escapeHtml(item.marriage ? `${formatDate(item.marriage.date)}, ${item.marriage.place}` : 'None recorded')}</dd></dl></article>`).join('')}</div>`;
    const update = () => {
      listState.query = document.getElementById('personSearch').value;
      listState.filterKey = document.getElementById('filterKey').value;
      listState.filterValue = document.getElementById('filterValue').value;
      listState.sortKey = document.getElementById('sortKey').value;
      renderTree();
    };
    ['personSearch', 'filterKey', 'filterValue', 'sortKey'].forEach((id) => document.getElementById(id).addEventListener(id === 'personSearch' || id === 'filterValue' ? 'input' : 'change', update));
    document.getElementById('sortDir').addEventListener('click', () => {
      listState.sortDir = listState.sortDir === 'asc' ? 'desc' : 'asc';
      renderTree();
    });
    stage.querySelectorAll('[data-sort]').forEach((button) => button.addEventListener('click', () => {
      if (listState.sortKey === button.dataset.sort) listState.sortDir = listState.sortDir === 'asc' ? 'desc' : 'asc';
      else { listState.sortKey = button.dataset.sort; listState.sortDir = 'asc'; }
      renderTree();
    }));
    bindPersonCards();
  }

  function bindPersonCards() {
    app.querySelectorAll('[data-person]').forEach((node) => node.addEventListener('click', () => selectPerson(node.dataset.person)));
  }
  function bindResearchGaps() {
    app.querySelectorAll('[data-gap-child]').forEach((node) => node.addEventListener('click', () => {
      startCreatePerson({ childId: node.dataset.gapChild, role: node.dataset.gapRole });
    }));
  }
  function renderPersonForm(mode, item) {
    const isCreate = mode === 'create';
    const contextChild = createContext?.childId ? person(createContext.childId) : null;
    const contextParent = createContext?.parentId ? person(createContext.parentId) : null;
    const draft = item || {
      name: { first: '', middle: null, last: '', maiden: null, marriedNames: [] },
      gender: createContext?.role === 'father' ? 'male' : createContext?.role === 'mother' ? 'female' : '',
      birth: null,
      death: null,
      marriage: null,
      migration: null,
      residences: [],
      notes: ''
    };
    const parents = item ? parentsOf(item) : [];
    const residence = draft.residences?.[0] || null;
    const title = isCreate ? 'Add person' : `Edit ${fullName(item)}`;
    const context = contextChild
      ? `<p class="form-context">This person will be linked as ${escapeHtml(roleLabel(createContext.role || 'parent').toLowerCase())} of ${escapeHtml(fullName(contextChild))}.</p>`
      : contextParent
        ? `<p class="form-context">This person will be linked as a child of ${escapeHtml(fullName(contextParent))}.</p>`
        : '';
    return `
      <form id="personForm" class="profile-form">
        <div class="profile-head">
          <p class="eyebrow">${escapeHtml(title)}</p>
          <button class="ghost small" id="cancelPersonEdit" type="button">Cancel</button>
        </div>
        ${context}
        <div class="form-section">
          <h4>Name</h4>
          <div class="form-grid">
            <label><span>First name</span><input name="firstName" value="${escapeHtml(draft.name?.first || '')}" autocomplete="off" required></label>
            <label><span>Middle names</span><input name="middleName" value="${escapeHtml(draft.name?.middle || '')}" autocomplete="off"></label>
            <label><span>Surname at birth / current surname</span><input name="lastName" value="${escapeHtml(draft.name?.last || '')}" autocomplete="off" required></label>
            <label><span>Maiden name</span><input name="maidenName" value="${escapeHtml(draft.name?.maiden || '')}" autocomplete="off"></label>
            <label><span>Married names</span><input name="marriedNames" value="${escapeHtml((draft.name?.marriedNames || []).join(', '))}" placeholder="Comma separated"></label>
            <label><span>Gender</span><select name="gender">
              ${['', 'female', 'male', 'unknown', 'other'].map((value) => `<option value="${value}" ${draft.gender === value ? 'selected' : ''}>${value || 'Not recorded'}</option>`).join('')}
            </select></label>
          </div>
        </div>
        <div class="form-section">
          <h4>Vital facts</h4>
          <div class="form-grid">
            <label><span>Birth date</span><input name="birthDate" value="${escapeHtml(draft.birth?.date || '')}" placeholder="2 MAR 1915"></label>
            <label><span>Birth place</span><input name="birthPlace" value="${escapeHtml(draft.birth?.place || '')}" placeholder="City, Country"></label>
            <label><span>Birth lat</span><input name="birthLat" value="${escapeHtml(draft.birth?.lat ?? '')}" inputmode="decimal"></label>
            <label><span>Birth lon</span><input name="birthLon" value="${escapeHtml(draft.birth?.lon ?? '')}" inputmode="decimal"></label>
            <label><span>Birth confidence</span><select name="birthConfidence">${confidenceOptions(draft.birth?.confidence || 'user-entered')}</select></label>
            <label><span>Death date</span><input name="deathDate" value="${escapeHtml(draft.death?.date || '')}" placeholder="Unknown if living"></label>
            <label><span>Death place</span><input name="deathPlace" value="${escapeHtml(draft.death?.place || '')}"></label>
            <label><span>Death lat</span><input name="deathLat" value="${escapeHtml(draft.death?.lat ?? '')}" inputmode="decimal"></label>
            <label><span>Death lon</span><input name="deathLon" value="${escapeHtml(draft.death?.lon ?? '')}" inputmode="decimal"></label>
            <label><span>Death confidence</span><select name="deathConfidence">${confidenceOptions(draft.death?.confidence || 'user-entered')}</select></label>
          </div>
        </div>
        <div class="form-section">
          <h4>Relationships</h4>
          <div class="form-grid">
            <label><span>Parent 1</span><select name="parentOne">${parentSelectOptions(parents[0] || '', draft.id)}</select></label>
            <label><span>Parent 2</span><select name="parentTwo">${parentSelectOptions(parents[1] || '', draft.id)}</select></label>
            <label><span>Spouse / partner</span><select name="spouseId">${spouseSelectOptions(draft.marriage?.spouseId || '', draft.id)}</select></label>
            <label><span>Marriage date</span><input name="marriageDate" value="${escapeHtml(draft.marriage?.date || '')}" placeholder="9 JAN 1988"></label>
            <label><span>Marriage place</span><input name="marriagePlace" value="${escapeHtml(draft.marriage?.place || '')}"></label>
            <label><span>Marriage confidence</span><select name="marriageConfidence">${confidenceOptions(draft.marriage?.confidence || 'user-entered')}</select></label>
            <input name="marriageLat" value="${escapeHtml(draft.marriage?.lat ?? '')}" type="hidden">
            <input name="marriageLon" value="${escapeHtml(draft.marriage?.lon ?? '')}" type="hidden">
          </div>
        </div>
        <div class="form-section">
          <h4>Residence and migration</h4>
          <div class="form-grid">
            <label><span>Residence date</span><input name="residenceDate" value="${escapeHtml(residence?.date || '')}"></label>
            <label><span>Residence place</span><input name="residencePlace" value="${escapeHtml(residence?.place || '')}"></label>
            <label><span>Residence lat</span><input name="residenceLat" value="${escapeHtml(residence?.lat ?? '')}" inputmode="decimal"></label>
            <label><span>Residence lon</span><input name="residenceLon" value="${escapeHtml(residence?.lon ?? '')}" inputmode="decimal"></label>
            <label><span>Residence confidence</span><select name="residenceConfidence">${confidenceOptions(residence?.confidence || 'user-entered')}</select></label>
            <label><span>Migration date</span><input name="migrationDate" value="${escapeHtml(draft.migration?.date || '')}"></label>
            <label><span>From place</span><input name="migrationFrom" value="${escapeHtml(draft.migration?.from || draft.migration?.fromPlace || '')}"></label>
            <label><span>To place</span><input name="migrationTo" value="${escapeHtml(draft.migration?.to || draft.migration?.toPlace || '')}"></label>
            <label><span>From lat</span><input name="migrationFromLat" value="${escapeHtml(draft.migration?.fromLat ?? '')}" inputmode="decimal"></label>
            <label><span>From lon</span><input name="migrationFromLon" value="${escapeHtml(draft.migration?.fromLon ?? '')}" inputmode="decimal"></label>
            <label><span>To lat</span><input name="migrationToLat" value="${escapeHtml(draft.migration?.toLat ?? '')}" inputmode="decimal"></label>
            <label><span>To lon</span><input name="migrationToLon" value="${escapeHtml(draft.migration?.toLon ?? '')}" inputmode="decimal"></label>
            <label><span>Migration confidence</span><select name="migrationConfidence">${confidenceOptions(draft.migration?.confidence || 'user-entered')}</select></label>
          </div>
        </div>
        <label class="notes-field"><span>Notes</span><textarea name="notes" rows="4">${escapeHtml(draft.notes || '')}</textarea></label>
        <div class="form-actions">
          <button class="primary" type="submit">${isCreate ? 'Create person' : 'Save changes'}</button>
          ${isCreate ? '' : '<button id="deletePerson" class="danger" type="button">Delete person</button>'}
        </div>
      </form>`;
  }
  function renderProfile() {
    const aside = document.getElementById('profile');
    if (!aside) return;
    const item = person(selectedPersonId);
    if (profileMode === 'create') {
      aside.innerHTML = renderPersonForm('create', null);
      document.getElementById('personForm').addEventListener('submit', (event) => {
        event.preventDefault();
        savePersonForm('create');
      });
      document.getElementById('cancelPersonEdit').addEventListener('click', () => {
        profileMode = 'view';
        createContext = null;
        renderTree();
      });
      return;
    }
    if (!item) {
      aside.innerHTML = `
        <div class="profile-head">
          <p class="eyebrow">Profile card</p>
          <button class="ghost small" id="closeProfile" type="button">Hide</button>
        </div>
        <p class="lede compact-lede">No person is selected yet.</p>
        <button id="emptyAddPerson" class="primary" type="button">Add first person</button>`;
      document.getElementById('closeProfile').addEventListener('click', () => {
        profileOpen = false;
        renderTree();
      });
      document.getElementById('emptyAddPerson').addEventListener('click', () => startCreatePerson());
      return;
    }
    if (profileMode === 'edit') {
      aside.innerHTML = renderPersonForm('edit', item);
      document.getElementById('personForm').addEventListener('submit', (event) => {
        event.preventDefault();
        savePersonForm('edit');
      });
      document.getElementById('cancelPersonEdit').addEventListener('click', () => {
        profileMode = 'view';
        createContext = null;
        renderTree();
      });
      document.getElementById('deletePerson')?.addEventListener('click', deleteSelectedPerson);
      return;
    }
    const marriage = item?.marriage;
    const migration = item?.migration;
    const parents = parentsOf(item).map((id) => person(id)).filter(Boolean);
    const children = tree.people.filter((candidate) => parentsOf(candidate).includes(item.id));
    aside.innerHTML = `
      <div class="profile-head">
        <p class="eyebrow">Profile card</p>
        <button class="ghost small" id="closeProfile" type="button">Hide</button>
      </div>
      <h3>${escapeHtml(fullName(item))}</h3>
      <div class="profile-actions">
        <button id="editPerson" class="primary small" type="button">Edit profile</button>
        <button id="addParentFromProfile" class="small" type="button">Add parent</button>
        <button id="addChildFromProfile" class="small" type="button">Add child</button>
      </div>
      <dl>
        <dt>Gender</dt><dd>${escapeHtml(item.gender || 'Not recorded')}</dd>
        <dt>Birth date</dt><dd>${escapeHtml(formatDate(item.birth?.date))}</dd>
        <dt>Birth place</dt><dd>${escapeHtml(item.birth?.place || 'Unknown')}</dd>
        <dt>Death date</dt><dd>${escapeHtml(formatDate(item.death?.date))}</dd>
        <dt>Death place</dt><dd>${escapeHtml(item.death?.place || 'Unknown')}</dd>
        <dt>Maiden name</dt><dd>${escapeHtml(item.name.maiden || 'Not applicable / unknown')}</dd>
        <dt>Married names</dt><dd>${escapeHtml((item.name.marriedNames || []).join(', ') || 'None recorded')}</dd>
        <dt>Parents</dt><dd>${escapeHtml(parents.map(fullName).join(', ') || 'Unknown')}</dd>
        <dt>Children</dt><dd>${escapeHtml(children.map(fullName).join(', ') || 'None recorded')}</dd>
        <dt>Marriage date</dt><dd>${escapeHtml(formatDate(marriage?.date))}</dd>
        <dt>Marriage place</dt><dd>${escapeHtml(marriage?.place || 'None recorded')}</dd>
        <dt>Residence</dt><dd>${escapeHtml((item.residences || []).map((fact) => [formatDate(fact.date), fact.place].filter(Boolean).join(', ')).join('; ') || 'None recorded')}</dd>
        <dt>Migration</dt><dd>${escapeHtml(migration ? `${migration.from} to ${migration.to}, ${formatDate(migration.date)}` : 'None recorded')}</dd>
        <dt>Notes</dt><dd>${escapeHtml(item.notes || 'No notes')}</dd>
      </dl>
      <button id="focusPerson" class="secondary" type="button">Focus tree here</button>`;
    document.getElementById('closeProfile').addEventListener('click', () => {
      profileOpen = false;
      renderTree();
    });
    document.getElementById('editPerson').addEventListener('click', startEditPerson);
    document.getElementById('addParentFromProfile').addEventListener('click', () => startCreatePerson({ childId: item.id, role: 'parent' }));
    document.getElementById('addChildFromProfile').addEventListener('click', () => startCreatePerson({ parentId: item.id, role: 'child' }));
    document.getElementById('focusPerson').addEventListener('click', () => setTreeRoot(item.id));
  }

  const DEG = Math.PI / 180;
  const journeyColors = {
    birth: '#ffd98a',
    record: '#c9d6f0',
    residence: '#ffe08a',
    census: '#d5c7ff',
    marriage: '#ff9eb2',
    divorce: '#c9a1ae',
    migration: '#6ee7d8',
    inferred: '#8d97b4',
    death: '#9aa7c7'
  };
  const journeyGlyphs = { birth: '✦', record: '◈', residence: '●', census: '◎', marriage: '❦', divorce: '⧉', migration: '➤', inferred: '…', death: '✝' };
  const gedcomMonthIndex = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
  const placeGazetteer = [
    ['wellington-new-zealand', 'Wellington, New Zealand', -41.2865, 174.7762, ['wellington', 'wellington new zealand']],
    ['auckland-new-zealand', 'Auckland, New Zealand', -36.8509, 174.7645, ['auckland', 'auckland new zealand']],
    ['dunedin-new-zealand', 'Dunedin, New Zealand', -45.8788, 170.5028, ['dunedin', 'dunedin new zealand']],
    ['christchurch-new-zealand', 'Christchurch, New Zealand', -43.5321, 172.6362, ['christchurch', 'christchurch new zealand']],
    ['rotorua-new-zealand', 'Rotorua, New Zealand', -38.1368, 176.2497, ['rotorua', 'rotorua new zealand']],
    ['lyttelton-new-zealand', 'Lyttelton, New Zealand', -43.6033, 172.7208, ['lyttelton', 'lyttelton new zealand']],
    ['te-aute-new-zealand', 'Te Aute, Hawke\'s Bay, New Zealand', -39.706, 176.645, ['te aute', 'te aute new zealand', 'hawkes bay', "hawke's bay"]],
    ['napier-new-zealand', 'Napier, New Zealand', -39.4928, 176.9120, ['napier', 'napier new zealand']],
    ['rotterdam-netherlands', 'Rotterdam, Netherlands', 51.9244, 4.4777, ['rotterdam', 'rotterdam netherlands', 'rotterdam nederland']],
    ['amsterdam-netherlands', 'Amsterdam, Netherlands', 52.3676, 4.9041, ['amsterdam', 'amsterdam netherlands']],
    ['netherlands', 'Netherlands', 52.1326, 5.2913, ['netherlands', 'nederland', 'holland']],
    ['liverpool-england', 'Liverpool, England', 53.4084, -2.9916, ['liverpool', 'liverpool england', 'liverpool uk']],
    ['london-england', 'London, England', 51.5072, -0.1276, ['london', 'london england', 'london uk']],
    ['england', 'England', 52.3555, -1.1743, ['england']],
    ['scotland', 'Scotland', 56.4907, -4.2026, ['scotland']],
    ['ireland', 'Ireland', 53.1424, -7.6921, ['ireland']],
    ['wales', 'Wales', 52.1307, -3.7837, ['wales']],
    ['united-kingdom', 'United Kingdom', 54.7, -3.5, ['united kingdom', 'great britain', 'uk']],
    ['sydney-australia', 'Sydney, Australia', -33.8688, 151.2093, ['sydney', 'sydney australia']],
    ['melbourne-australia', 'Melbourne, Australia', -37.8136, 144.9631, ['melbourne', 'melbourne australia']],
    ['hobart-australia', 'Hobart, Australia', -42.8821, 147.3272, ['hobart', 'hobart tasmania']],
    ['australia', 'Australia', -25.2744, 133.7751, ['australia']],
    ['new-york-usa', 'New York, United States', 40.7128, -74.0060, ['new york', 'new york usa', 'new york united states']],
    ['boston-usa', 'Boston, United States', 42.3601, -71.0589, ['boston', 'boston massachusetts']],
    ['san-francisco-usa', 'San Francisco, United States', 37.7749, -122.4194, ['san francisco', 'san francisco california']],
    ['chicago-usa', 'Chicago, United States', 41.8781, -87.6298, ['chicago', 'chicago illinois']],
    ['los-angeles-usa', 'Los Angeles, United States', 34.0522, -118.2437, ['los angeles', 'los angeles california']],
    ['united-states', 'United States', 39.8283, -98.5795, ['united states', 'usa', 'u.s.a.', 'america']],
    ['canada', 'Canada', 56.1304, -106.3468, ['canada']],
    ['vancouver-canada', 'Vancouver, Canada', 49.2827, -123.1207, ['vancouver', 'vancouver canada']],
    ['toronto-canada', 'Toronto, Canada', 43.6532, -79.3832, ['toronto', 'toronto canada']],
    ['south-africa', 'South Africa', -30.5595, 22.9375, ['south africa']],
    ['cape-town-south-africa', 'Cape Town, South Africa', -33.9249, 18.4241, ['cape town', 'cape town south africa']],
    ['germany', 'Germany', 51.1657, 10.4515, ['germany', 'deutschland']],
    ['berlin-germany', 'Berlin, Germany', 52.52, 13.405, ['berlin', 'berlin germany']],
    ['france', 'France', 46.2276, 2.2137, ['france']],
    ['paris-france', 'Paris, France', 48.8566, 2.3522, ['paris', 'paris france']],
    ['italy', 'Italy', 41.8719, 12.5674, ['italy', 'italia']],
    ['rome-italy', 'Rome, Italy', 41.9028, 12.4964, ['rome', 'roma', 'rome italy']],
    ['india', 'India', 20.5937, 78.9629, ['india']],
    ['china', 'China', 35.8617, 104.1954, ['china']],
    ['japan', 'Japan', 36.2048, 138.2529, ['japan']],
    ['new-zealand', 'New Zealand', -39.9, 176.2, ['new zealand', 'aotearoa', 'nz']]
  ].map(([key, name, lat, lon, aliases]) => ({ key, name, lat, lon, aliases: aliases.map(normalizePlaceToken), precision: aliases.length > 2 ? 'country' : 'city' }));
  const landPolygons = [
    [[-168, 72], [-132, 70], [-104, 58], [-80, 47], [-70, 27], [-98, 17], [-125, 31], [-150, 52]],
    [[-82, 13], [-50, 4], [-38, -18], [-55, -54], [-76, -39], [-78, -5]],
    [[-11, 36], [12, 58], [44, 47], [32, 30], [8, 36]],
    [[-18, 34], [45, 32], [51, -30], [17, -35], [-12, -22]],
    [[42, 66], [96, 72], [150, 54], [148, 20], [102, 5], [65, 18]],
    [[113, -11], [154, -18], [146, -43], [116, -35]],
    [[166, -47], [178, -42], [176, -34], [170, -37]],
    [[2, 51], [8, 53], [6, 57], [-5, 56], [-8, 51]],
    [[3, 52], [7, 53], [7, 50], [3, 50]]
  ];

  function normalizePlaceToken(value) {
    return String(value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function parseIsoYearFraction(value) {
    const match = String(value || '').trim().match(/^(\d{3,4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/);
    if (!match) return null;
    const year = Number(match[1]);
    const month = match[2] ? Number(match[2]) : null;
    const day = match[3] ? Number(match[3]) : null;
    if (!month) return year + 0.5;
    return year + ((month - 1) + ((day || 15) - 1) / 31) / 12;
  }
  function parseGedcomYearFraction(value) {
    const clean = String(value || '').trim().toUpperCase().replace(/^@#D[^@]+@\s*/, '').replace(/\s+/g, ' ');
    if (!clean) return null;
    let match = clean.match(/^(\d{1,2})\s+([A-Z]{3})\s+(\d{3,4})$/);
    if (match && gedcomMonthIndex[match[2]]) return Number(match[3]) + ((gedcomMonthIndex[match[2]] - 1) + (Number(match[1]) - 1) / 31) / 12;
    match = clean.match(/^([A-Z]{3})\s+(\d{3,4})$/);
    if (match && gedcomMonthIndex[match[1]]) return Number(match[2]) + (gedcomMonthIndex[match[1]] - 0.5) / 12;
    match = clean.match(/^(\d{3,4})$/);
    if (match) return Number(match[1]) + 0.5;
    return parseIsoYearFraction(clean);
  }
  function parseJourneyDate(value) {
    if (!value) return null;
    if (typeof value === 'object') {
      const from = parseJourneyDate(value.from);
      const to = parseJourneyDate(value.to);
      const label = value.original || [from?.label, to?.label].filter(Boolean).join(' - ');
      if (from && to) return { t: (from.t + to.t) / 2, t0: from.t0, t1: to.t1, year: Math.floor((from.t + to.t) / 2), label, approx: true, raw: label };
      if (from) return { ...from, approx: true, label: label || from.label };
      if (to) return { ...to, approx: true, label: label || to.label };
      return null;
    }
    const raw = String(value || '').trim();
    const clean = raw.toUpperCase().replace(/^@#D[^@]+@\s*/, '').replace(/\s+/g, ' ');
    const range = clean.match(/^(?:BET|BETWEEN)\s+(.+?)\s+(?:AND|TO)\s+(.+)$/) || clean.match(/^FROM\s+(.+?)\s+TO\s+(.+)$/);
    if (range) {
      const from = parseJourneyDate(range[1]);
      const to = parseJourneyDate(range[2]);
      if (from && to) return { t: (from.t + to.t) / 2, t0: from.t0, t1: to.t1, year: Math.floor((from.t + to.t) / 2), label: raw, approx: true, raw };
    }
    const before = clean.match(/^BEF(?:ORE)?\s+(.+)$/);
    if (before) {
      const date = parseJourneyDate(before[1]);
      if (date) return { t: date.t - 0.45, t0: date.t - 1.2, t1: date.t, year: Math.floor(date.t - 0.45), label: raw, approx: true, raw };
    }
    const after = clean.match(/^AFT(?:ER)?\s+(.+)$/);
    if (after) {
      const date = parseJourneyDate(after[1]);
      if (date) return { t: date.t + 0.45, t0: date.t, t1: date.t + 1.2, year: Math.floor(date.t + 0.45), label: raw, approx: true, raw };
    }
    const approx = clean.match(/^(ABT|ABOUT|CAL|EST|CIR|CA)\s+(.+)$/);
    if (approx) {
      const date = parseJourneyDate(approx[2]);
      if (date) return { ...date, approx: true, label: raw, raw };
    }
    const fractional = parseGedcomYearFraction(clean);
    if (fractional == null) return null;
    const exactDay = /^(\d{1,2})\s+[A-Z]{3}\s+\d{3,4}$/.test(clean) || /^\d{4}-\d{2}-\d{2}$/.test(clean);
    const label = /^\d{3,4}(?:-\d{1,2})?(?:-\d{1,2})?$/.test(raw) ? formatDate(raw) : raw;
    return { t: fractional, t0: fractional, t1: fractional, year: Math.floor(fractional), label, approx: !exactDay, raw };
  }
  function eventYearLabel(value) {
    const parsed = parseJourneyDate(value);
    return parsed ? parsed.label : formatDate(value);
  }
  function lineColorForSurname(surname) {
    const key = normalizePlaceToken(surname || 'unknown');
    let hash = 0;
    for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) % 360;
    return new THREE.Color(`hsl(${hash}, 62%, 66%)`).getStyle();
  }
  function resolveJourneyPlace(place, lat, lon) {
    const numericLat = Number(lat);
    const numericLon = Number(lon);
    if (Number.isFinite(numericLat) && Number.isFinite(numericLon)) {
      return { key: `recorded-${normalizePlaceToken(place) || numericLat + '-' + numericLon}`, name: place || `${numericLat.toFixed(2)}, ${numericLon.toFixed(2)}`, lat: numericLat, lon: numericLon, precision: 'recorded' };
    }
    const needle = normalizePlaceToken(place);
    if (!needle) return null;
    let best = null;
    for (const rec of placeGazetteer) {
      for (const alias of rec.aliases) {
        const exact = needle === alias;
        const suffix = needle.endsWith(' ' + alias);
        const contains = needle.includes(alias) || alias.includes(needle);
        if (!exact && !suffix && !contains) continue;
        const score = (exact ? 1000 : suffix ? 700 : 300) + alias.length;
        if (!best || score > best.score) best = { score, rec };
      }
    }
    if (!best) return null;
    return { ...best.rec, name: place || best.rec.name, canonicalName: best.rec.name };
  }
  function latLonVector(lat, lon, radius = 1) {
    const latRad = lat * DEG;
    const lonRad = lon * DEG;
    return new THREE.Vector3(
      radius * Math.cos(latRad) * Math.sin(lonRad),
      radius * Math.sin(latRad),
      radius * Math.cos(latRad) * Math.cos(lonRad)
    );
  }
  function slerpVector(a, b, t) {
    const start = a.clone().normalize();
    const end = b.clone().normalize();
    const dot = Math.max(-1, Math.min(1, start.dot(end)));
    const angle = Math.acos(dot);
    if (angle < 0.0001) return start;
    const sin = Math.sin(angle);
    return start.multiplyScalar(Math.sin((1 - t) * angle) / sin).add(end.multiplyScalar(Math.sin(t * angle) / sin)).normalize();
  }
  function arcPointFor(travel, progress, radius = 1.04) {
    const start = travel.fromVec || latLonVector(travel.fromRec.lat, travel.fromRec.lon, 1);
    const end = travel.toVec || latLonVector(travel.toRec.lat, travel.toRec.lon, 1);
    const lift = (travel.inferred ? 0.12 : 0.24) * Math.sin(Math.PI * progress);
    return slerpVector(start, end, progress).multiplyScalar(radius + lift);
  }
  function angleBetweenPlaces(a, b) {
    if (!a || !b) return 0;
    return latLonVector(a.lat, a.lon, 1).angleTo(latLonVector(b.lat, b.lon, 1));
  }

  function buildJourneyDatasetFromRootsTree(sourceTree) {
    const people = sourceTree.people.map((item) => ({
      id: item.id,
      displayName: fullName(item),
      given: [item.name.first, item.name.middle].filter(Boolean).join(' '),
      surname: item.name.maiden || item.name.last || '',
      sex: item.gender === 'female' ? 'F' : item.gender === 'male' ? 'M' : '',
      birth: item.birth ? { ...item.birth } : null,
      death: item.death ? { ...item.death } : null,
      residences: (item.residences || []).map((fact) => ({ ...fact, type: 'residence' })),
      census: (item.census || []).map((fact) => ({ ...fact, type: 'census' })),
      migrations: item.migration ? [{ ...item.migration, type: 'migration' }] : [],
      marriages: item.marriage ? [{ ...item.marriage }] : [],
      parents: parentsOf(item),
      spouses: item.marriage?.spouseId ? [item.marriage.spouseId] : [],
      children: [],
      source: hasLocalTree() ? 'local' : 'sample'
    }));
    const byId = new Map(people.map((item) => [item.id, item]));
    people.forEach((item) => item.parents.forEach((parentId) => byId.get(parentId)?.children.push(item.id)));
    const families = [];
    const seen = new Set();
    people.forEach((item) => item.marriages.forEach((marriage) => {
      if (!marriage.spouseId || !byId.has(marriage.spouseId)) return;
      const key = [item.id, marriage.spouseId].sort().join('|') + '|' + (marriage.date || '');
      if (seen.has(key)) return;
      seen.add(key);
      families.push({ id: `fam-${key}`, spouseIds: [item.id, marriage.spouseId], children: [], marriage: { ...marriage }, divorce: marriage.divorce || null });
    }));
    return {
      name: sourceTree.project?.name || 'Sample Roots Project',
      source: sourceTree.project?.source || (hasLocalTree() ? 'local' : 'sample'),
      homePerson: sourceTree.project?.homePerson || selectedPersonId,
      people,
      families,
      fileName: sourceTree.project?.fileName || null
    };
  }

  function parseGedcomName(value) {
    const raw = String(value || '').trim();
    const match = raw.match(/^(.*?)\s*\/(.*?)\/(.*)$/);
    if (!match) return { displayName: raw || 'Unnamed person', given: raw, surname: '' };
    const given = match[1].trim();
    const surname = match[2].trim();
    const suffix = match[3].trim();
    return { displayName: [given, surname, suffix].filter(Boolean).join(' ') || 'Unnamed person', given, surname };
  }
  function pointerId(value) {
    return String(value || '').replaceAll('@', '').trim();
  }
  function parseGedcom(text, fileName = 'local GEDCOM') {
    const people = new Map();
    const families = new Map();
    let current = null;
    let currentFact = null;
    const getPerson = (id) => {
      const key = `ged-${id}`;
      if (!people.has(key)) people.set(key, { id: key, gedcomId: id, displayName: id, given: '', surname: '', sex: '', birth: null, death: null, residences: [], census: [], migrations: [], marriages: [], parents: [], spouses: [], children: [], famc: [], fams: [], notes: '', source: 'gedcom' });
      return people.get(key);
    };
    const getFamily = (id) => {
      const key = `ged-${id}`;
      if (!families.has(key)) families.set(key, { id: key, gedcomId: id, spouseIds: [], children: [], marriage: null, divorce: null });
      return families.get(key);
    };
    function startFact(target, tag) {
      const fact = { tag, date: '', place: '', confidence: 'imported' };
      if (target.kind === 'INDI') {
        if (tag === 'BIRT') target.record.birth = fact;
        else if (tag === 'DEAT') target.record.death = fact;
        else if (tag === 'CENS') target.record.census.push({ ...fact, type: 'census' }), currentFact = target.record.census[target.record.census.length - 1];
        else if (tag === 'IMMI' || tag === 'EMIG') target.record.migrations.push({ ...fact, type: 'migration' }), currentFact = target.record.migrations[target.record.migrations.length - 1];
        else target.record.residences.push({ ...fact, type: tag.toLowerCase() }), currentFact = target.record.residences[target.record.residences.length - 1];
        if (tag === 'BIRT' || tag === 'DEAT') currentFact = fact;
      } else if (target.kind === 'FAM') {
        if (tag === 'MARR') target.record.marriage = fact;
        if (tag === 'DIV') target.record.divorce = fact;
        currentFact = fact;
      }
    }
    String(text || '').split(/\r?\n/).forEach((line) => {
      const match = line.match(/^(\d+)\s+(?:@([^@]+)@\s+)?([A-Z0-9_]+)(?:\s+(.*))?$/i);
      if (!match) return;
      const level = Number(match[1]);
      const pointer = match[2];
      const tag = match[3].toUpperCase();
      const value = (match[4] || '').trim();
      if (level === 0) {
        currentFact = null;
        if (tag === 'INDI' && pointer) current = { kind: 'INDI', record: getPerson(pointer) };
        else if (tag === 'FAM' && pointer) current = { kind: 'FAM', record: getFamily(pointer) };
        else current = null;
        return;
      }
      if (!current) return;
      if (level === 1) {
        currentFact = null;
        if (current.kind === 'INDI') {
          if (tag === 'NAME') Object.assign(current.record, parseGedcomName(value));
          else if (tag === 'SEX') current.record.sex = value;
          else if (tag === 'FAMC') current.record.famc.push(`ged-${pointerId(value)}`);
          else if (tag === 'FAMS') current.record.fams.push(`ged-${pointerId(value)}`);
          else if (tag === 'NOTE') current.record.notes = [current.record.notes, value].filter(Boolean).join('\n');
          else if (['BIRT', 'DEAT', 'RESI', 'CENS', 'OCCU', 'EVEN', 'FACT', 'IMMI', 'EMIG'].includes(tag)) startFact(current, tag);
        } else if (current.kind === 'FAM') {
          if (tag === 'HUSB' || tag === 'WIFE') current.record.spouseIds.push(`ged-${pointerId(value)}`);
          else if (tag === 'CHIL') current.record.children.push(`ged-${pointerId(value)}`);
          else if (tag === 'MARR' || tag === 'DIV') startFact(current, tag);
        }
        return;
      }
      if (currentFact && level >= 2) {
        if (tag === 'DATE') currentFact.date = value;
        if (tag === 'PLAC') currentFact.place = value;
        if (tag === 'TYPE') currentFact.type = value.toLowerCase();
        if (tag === 'NOTE') {
          const confidence = value.match(/^Confidence:\s*(.+)$/i);
          const from = value.match(/^From:\s*(.+)$/i);
          if (confidence) currentFact.confidence = confidence[1].trim().toLowerCase();
          else if (from) currentFact.from = from[1].trim();
          else if (!currentFact.note) currentFact.note = value;
        }
      }
    });
    for (const family of families.values()) {
      family.spouseIds = [...new Set(family.spouseIds.filter((id) => people.has(id)))];
      family.children = [...new Set(family.children.filter((id) => people.has(id)))];
      family.spouseIds.forEach((spouseId) => {
        const person = people.get(spouseId);
        family.spouseIds.filter((id) => id !== spouseId).forEach((otherId) => { if (!person.spouses.includes(otherId)) person.spouses.push(otherId); });
        if (family.marriage) person.marriages.push({ ...family.marriage, spouseId: family.spouseIds.find((id) => id !== spouseId), divorce: family.divorce });
      });
      family.children.forEach((childId) => {
        const child = people.get(childId);
        child.parents = [...new Set([...child.parents, ...family.spouseIds])];
        family.spouseIds.forEach((parentId) => {
          const parent = people.get(parentId);
          if (parent && !parent.children.includes(childId)) parent.children.push(childId);
        });
      });
    }
    const parsedPeople = [...people.values()].filter((item) => item.displayName && item.displayName !== item.gedcomId || item.birth || item.death || item.residences.length || item.marriages.length);
    return { name: fileName.replace(/\.(ged|gedcom|txt)$/i, '') || 'Imported GEDCOM', source: 'gedcom', fileName, homePerson: parsedPeople[0]?.id || '', people: parsedPeople, families: [...families.values()] };
  }

  function treeModelFromGedcom(dataset) {
    if (!dataset?.people?.length) throw new Error('No individual records were found in this GEDCOM.');
    const importedPeople = dataset.people.map((item) => {
      const givenParts = String(item.given || '').trim().split(/\s+/).filter(Boolean);
      const displayParts = String(item.displayName || '').trim().split(/\s+/).filter(Boolean);
      const first = givenParts.shift() || displayParts.shift() || 'Unnamed';
      const middle = givenParts.length ? givenParts.join(' ') : null;
      const last = item.surname || displayParts.join(' ') || 'Person';
      const migration = item.migrations?.[0]
        ? normalizeFact({
            ...item.migrations[0],
            to: item.migrations[0].to || item.migrations[0].toPlace || item.migrations[0].place,
            confidence: item.migrations[0].confidence || 'imported'
          })
        : null;
      const marriage = item.marriages?.[0]
        ? normalizeFact({ ...item.marriages[0], confidence: item.marriages[0].confidence || 'imported' })
        : null;
      return {
        id: item.id,
        gedcomId: item.gedcomId,
        name: { first, middle, last, maiden: null, marriedNames: [] },
        gender: item.sex === 'F' ? 'female' : item.sex === 'M' ? 'male' : item.sex ? 'unknown' : '',
        birth: item.birth ? normalizeFact({ ...item.birth, confidence: item.birth.confidence || 'imported' }) : null,
        death: item.death ? normalizeFact({ ...item.death, confidence: item.death.confidence || 'imported' }) : null,
        marriage,
        migration,
        residences: (item.residences || []).map((fact) => normalizeFact({ ...fact, confidence: fact.confidence || 'imported' })).filter(Boolean),
        census: (item.census || []).map((fact) => normalizeFact({ ...fact, confidence: fact.confidence || 'imported' })).filter(Boolean),
        parents: [...new Set(item.parents || [])],
        notes: item.notes || ''
      };
    });
    const importedIds = new Set(importedPeople.map((item) => item.id));
    const relationships = importedPeople.flatMap((item) => item.parents
      .filter((parentId) => importedIds.has(parentId))
      .map((parentId) => ({ type: 'parent-child', parentId, childId: item.id, confidence: 'imported' })));
    return normalizeTreeModel({
      project: {
        name: dataset.name || 'Imported GEDCOM',
        subject: importedPeople[0] ? fullName(importedPeople[0]) : 'Imported tree',
        homePerson: importedPeople[0]?.id || '',
        privacy: 'private browser-local GEDCOM',
        source: 'gedcom',
        fileName: dataset.fileName || 'imported.ged',
        importedAt: new Date().toISOString()
      },
      people: importedPeople,
      relationships,
      workers: cloneData(sampleTree.workers || []),
      sourcePacks: cloneData(sampleTree.sourcePacks || []),
      questions: cloneData(sampleTree.questions || []),
      sources: [],
      citations: [],
      claims: [],
      reviewQueue: [],
      negativeSearches: []
    });
  }

  function importGedcomText(text, fileName = 'imported.ged') {
    const sourceText = String(text || '');
    if (!sourceText.trim()) throw new Error('The selected GEDCOM is empty.');
    const dataset = parseGedcom(sourceText, fileName);
    const nextTree = treeModelFromGedcom(dataset);
    const previousTree = tree;
    tree = nextTree;
    selectedPersonId = tree.project.homePerson || tree.people[0]?.id || '';
    rootPersonId = selectedPersonId;
    profileMode = 'view';
    createContext = null;
    rebuildIndexes();
    if (!saveLocalTree(`imported GEDCOM ${fileName}`)) {
      tree = previousTree;
      rebuildIndexes();
      throw new Error('The imported tree could not be saved in this browser. The previous tree is unchanged.');
    }
    return tree;
  }

  async function importGedcomFile(file, onSuccess) {
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error('This GEDCOM is larger than the 20 MB browser import limit.');
      importGedcomText(await file.text(), file.name);
      onSuccess?.();
    } catch (error) {
      console.error('Unable to import GEDCOM.', error);
      alert(error.message || 'Unable to import this GEDCOM.');
    }
  }

  function buildJourneyRuntime(dataset) {
    const peopleByJourneyId = new Map(dataset.people.map((item) => [item.id, item]));
    const unresolved = new Map();
    const models = new Map();
    const events = [];
    const travels = [];
    function noteUnresolved(place, owner) {
      if (!place) return;
      const key = normalizePlaceToken(place);
      if (!unresolved.has(key)) unresolved.set(key, { place, owners: new Set() });
      if (owner) unresolved.get(key).owners.add(owner);
    }
    function resolvedFact(fact, owner) {
      if (!fact) return null;
      const date = parseJourneyDate(fact.date);
      const rec = resolveJourneyPlace(fact.place || fact.to || fact.toPlace, fact.lat, fact.lon);
      if ((fact.place || fact.toPlace) && !rec) noteUnresolved(fact.place || fact.toPlace, owner);
      return { ...fact, dateInfo: date, placeRec: rec };
    }
    function touch(model, t) {
      if (t == null) return;
      model.firstT = model.firstT == null ? t : Math.min(model.firstT, t);
      model.lastT = model.lastT == null ? t : Math.max(model.lastT, t);
    }
    function addStay(model, fact, type) {
      const resolved = resolvedFact(fact, model.person.displayName);
      if (!resolved?.dateInfo) return null;
      touch(model, resolved.dateInfo.t);
      if (!resolved.placeRec) return null;
      const stay = { t: resolved.dateInfo.t, fact: resolved, type, placeRec: resolved.placeRec, vec: latLonVector(resolved.placeRec.lat, resolved.placeRec.lon, 1) };
      model.stays.push(stay);
      return stay;
    }
    dataset.people.forEach((personItem) => {
      const model = {
        id: personItem.id,
        person: personItem,
        color: lineColorForSurname(personItem.surname || personItem.displayName),
        birth: resolvedFact(personItem.birth, personItem.displayName),
        death: resolvedFact(personItem.death, personItem.displayName),
        stays: [],
        travels: [],
        states: [],
        firstT: null,
        lastT: null,
        appearT: null,
        endT: null,
        visible: false
      };
      models.set(personItem.id, model);
      addStay(model, personItem.birth, 'birth');
      (personItem.residences || []).forEach((fact) => addStay(model, fact, fact.type || 'residence'));
      (personItem.census || []).forEach((fact) => addStay(model, fact, 'census'));
      (personItem.marriages || []).forEach((fact) => addStay(model, fact, 'marriage'));
      addStay(model, personItem.death, 'death');
      (personItem.migrations || []).forEach((fact) => {
        const dateInfo = parseJourneyDate(fact.date);
        const toRec = resolveJourneyPlace(fact.to || fact.toPlace || fact.place, fact.toLat, fact.toLon) || resolveJourneyPlace(fact.place, fact.lat, fact.lon);
        const fromRec = resolveJourneyPlace(fact.from || fact.fromPlace, fact.fromLat, fact.fromLon);
        if ((fact.to || fact.toPlace || fact.place) && !toRec) noteUnresolved(fact.to || fact.toPlace || fact.place, personItem.displayName);
        if ((fact.from || fact.fromPlace) && !fromRec) noteUnresolved(fact.from || fact.fromPlace, personItem.displayName);
        if (!dateInfo || !toRec) return;
        const travel = { id: `travel-${model.id}-${model.travels.length}`, model, personIds: [model.id], t0: dateInfo.t0, t1: dateInfo.t1, fromRec, toRec, fromVec: fromRec ? latLonVector(fromRec.lat, fromRec.lon, 1) : null, toVec: latLonVector(toRec.lat, toRec.lon, 1), inferred: false, confidence: fact.confidence || 'imported', dateInfo, vessel: fact.vessel || null };
        model.travels.push(travel);
        touch(model, dateInfo.t1);
      });
      if (model.birth?.dateInfo) touch(model, model.birth.dateInfo.t);
      if (model.death?.dateInfo) touch(model, model.death.dateInfo.t);
    });
    dataset.people.forEach((child) => {
      const childModel = models.get(child.id);
      if (!childModel?.birth?.dateInfo || !childModel.birth.placeRec) return;
      child.parents.forEach((parentId) => {
        const parent = models.get(parentId);
        if (!parent) return;
        parent.stays.push({ t: childModel.birth.dateInfo.t, fact: childModel.birth, type: 'child-birth', placeRec: childModel.birth.placeRec, vec: latLonVector(childModel.birth.placeRec.lat, childModel.birth.placeRec.lon, 1) });
        touch(parent, childModel.birth.dateInfo.t);
      });
    });
    models.forEach((model) => {
      model.stays.sort((a, b) => a.t - b.t);
      model.travels.sort((a, b) => a.t0 - b.t0);
      const controls = [
        ...model.stays.map((stay) => ({ kind: 'stay', t0: stay.t, t1: stay.t, stay })),
        ...model.travels.map((travel) => ({ kind: 'travel', t0: travel.t0, t1: travel.t1, travel }))
      ].sort((a, b) => a.t0 - b.t0 || a.t1 - b.t1);
      let current = null;
      controls.forEach((control) => {
        if (control.kind === 'travel') {
          const travel = control.travel;
          if (!travel.fromRec && current) {
            travel.fromRec = current.placeRec;
            travel.fromVec = current.vec;
          }
          if (!travel.fromVec) travel.fromVec = travel.toVec;
          model.states.push({ kind: 'travel', t0: travel.t0, t1: travel.t1, travel });
          current = { vec: travel.toVec, placeRec: travel.toRec, t: travel.t1 };
          travels.push(travel);
          return;
        }
        const stay = control.stay;
        if (current && stay.t > current.t && current.placeRec && stay.placeRec && angleBetweenPlaces(current.placeRec, stay.placeRec) > 0.025) {
          const duration = Math.min(2.2, Math.max(0.35, (stay.t - current.t) * 0.28));
          const inferred = { id: `inferred-${model.id}-${model.states.length}`, model, personIds: [model.id], t0: Math.max(current.t + 0.01, stay.t - duration), t1: stay.t, fromRec: current.placeRec, toRec: stay.placeRec, fromVec: current.vec, toVec: stay.vec, inferred: true, confidence: 'uncertain', dateInfo: { t: stay.t, t0: Math.max(current.t + 0.01, stay.t - duration), t1: stay.t, year: Math.floor(stay.t), label: `by ${Math.floor(stay.t)}`, approx: true } };
          model.travels.push(inferred);
          model.states.push({ kind: 'travel', t0: inferred.t0, t1: inferred.t1, travel: inferred });
          travels.push(inferred);
        }
        model.states.push({ kind: 'stay', t0: stay.t, t1: stay.t, stay });
        current = { vec: stay.vec, placeRec: stay.placeRec, t: stay.t };
      });
      model.visible = model.firstT != null && model.states.length > 0;
      model.appearT = model.birth?.dateInfo?.t ?? model.firstT;
      model.endT = model.death?.dateInfo?.t ?? (model.firstT == null ? Infinity : Math.max(model.lastT + 8, (model.birth?.dateInfo?.t ?? model.firstT) + 95));
    });
    function personAt(model, t) {
      let vec = null;
      let placeRec = null;
      let moving = false;
      let travel = null;
      for (const state of model.states) {
        if (state.kind === 'stay') {
          if (state.t0 <= t) { vec = state.stay.vec; placeRec = state.stay.placeRec; moving = false; travel = null; }
          else break;
        } else if (state.t0 <= t && t <= state.t1) {
          const progress = Math.min(1, Math.max(0, (t - state.t0) / Math.max(0.001, state.t1 - state.t0)));
          vec = arcPointFor(state.travel, progress, 1.035);
          placeRec = progress < 0.5 ? state.travel.fromRec : state.travel.toRec;
          moving = true;
          travel = state.travel;
          break;
        } else if (state.t1 < t) {
          vec = state.travel.toVec;
          placeRec = state.travel.toRec;
          moving = false;
          travel = null;
        } else break;
      }
      if (!vec && model.states.length) {
        const first = model.states[0];
        if (first.kind === 'stay') { vec = first.stay.vec; placeRec = first.stay.placeRec; }
        else { vec = first.travel.fromVec; placeRec = first.travel.fromRec; }
      }
      return { vec, placeRec, moving, travel };
    }
    function addEvent(event) {
      if (event.t == null) return;
      event.year = Math.floor(event.t);
      event.color = journeyColors[event.type] || '#ffffff';
      event.glyph = journeyGlyphs[event.type] || 'o';
      events.push(event);
    }
    models.forEach((model) => {
      const p = model.person;
      if (!model.visible) return;
      if (model.birth?.dateInfo) addEvent({ type: 'birth', t: model.birth.dateInfo.t, t0: model.birth.dateInfo.t0, t1: model.birth.dateInfo.t1, dateLabel: model.birth.dateInfo.label, approx: model.birth.dateInfo.approx, personIds: [p.id], label: `${p.displayName} is born`, place: model.birth.place || p.birth?.place, placeRec: model.birth.placeRec, confidence: p.birth?.confidence || 'imported' });
      else addEvent({ type: 'record', t: model.firstT, t0: model.firstT, t1: model.firstT, dateLabel: String(Math.floor(model.firstT)), approx: true, personIds: [p.id], label: `${p.displayName} enters the record`, placeRec: personAt(model, model.firstT).placeRec, confidence: 'uncertain' });
      if (model.death?.dateInfo) addEvent({ type: 'death', t: model.death.dateInfo.t, t0: model.death.dateInfo.t0, t1: model.death.dateInfo.t1, dateLabel: model.death.dateInfo.label, approx: model.death.dateInfo.approx, personIds: [p.id], label: `${p.displayName} dies`, place: model.death.place || p.death?.place, placeRec: model.death.placeRec, confidence: p.death?.confidence || 'imported' });
      (p.residences || []).forEach((fact) => {
        const resolved = resolvedFact(fact, p.displayName);
        if (resolved?.dateInfo) addEvent({ type: fact.type === 'census' ? 'census' : 'residence', t: resolved.dateInfo.t, t0: resolved.dateInfo.t0, t1: resolved.dateInfo.t1, dateLabel: resolved.dateInfo.label, approx: resolved.dateInfo.approx, personIds: [p.id], label: `${p.displayName} lives in ${cityOf(fact.place)}`, place: fact.place, placeRec: resolved.placeRec, confidence: fact.confidence || 'imported' });
      });
    });
    const seenMarriage = new Set();
    dataset.people.forEach((p) => (p.marriages || []).forEach((marriage) => {
      if (!marriage.spouseId || !peopleByJourneyId.has(marriage.spouseId)) return;
      const key = [p.id, marriage.spouseId].sort().join('|') + '|' + (marriage.date || '');
      if (seenMarriage.has(key)) return;
      seenMarriage.add(key);
      const resolved = resolvedFact(marriage, p.displayName);
      if (resolved?.dateInfo) addEvent({ type: 'marriage', t: resolved.dateInfo.t, t0: resolved.dateInfo.t0, t1: resolved.dateInfo.t1, dateLabel: resolved.dateInfo.label, approx: resolved.dateInfo.approx, personIds: [p.id, marriage.spouseId], label: `${p.displayName} marries ${peopleByJourneyId.get(marriage.spouseId).displayName}`, place: marriage.place, placeRec: resolved.placeRec, confidence: marriage.confidence || 'imported' });
      if (marriage.divorce) {
        const div = resolvedFact(marriage.divorce, p.displayName);
        if (div?.dateInfo) addEvent({ type: 'divorce', t: div.dateInfo.t, t0: div.dateInfo.t0, t1: div.dateInfo.t1, dateLabel: div.dateInfo.label, approx: true, personIds: [p.id, marriage.spouseId], label: `${p.displayName} and ${peopleByJourneyId.get(marriage.spouseId).displayName} divorce`, place: marriage.divorce.place, placeRec: div.placeRec, confidence: marriage.divorce.confidence || 'imported' });
      }
    }));
    travels.forEach((travel) => {
      if (!travel.toRec || !travel.model.visible) return;
      const fromName = travel.fromRec ? cityOf(travel.fromRec.name) : 'unknown origin';
      const toName = cityOf(travel.toRec.name);
      addEvent({ type: travel.inferred ? 'inferred' : 'migration', t: (travel.t0 + travel.t1) / 2, t0: travel.t0, t1: travel.t1, dateLabel: travel.dateInfo?.label || String(Math.floor((travel.t0 + travel.t1) / 2)), approx: true, personIds: travel.personIds, label: `${travel.model.person.displayName} ${travel.inferred ? 'moves toward' : 'migrates to'} ${toName}`, place: travel.toRec.name, placeRec: travel.toRec, fromRec: travel.fromRec, toRec: travel.toRec, travelRef: travel, routeLabel: `${fromName} -> ${toName}`, confidence: travel.confidence || 'uncertain' });
    });
    events.sort((a, b) => a.t - b.t || a.label.localeCompare(b.label));
    events.forEach((event, index) => { event.index = index; });
    const times = events.map((event) => event.t).filter(Number.isFinite);
    const start = times.length ? Math.floor(Math.min(...times) / 10) * 10 - 2 : 1900;
    const end = times.length ? Math.max(new Date().getFullYear(), Math.ceil(Math.max(...times)) + 1) : 2026;
    const surnameMap = new Map();
    dataset.people.forEach((p) => {
      const surname = p.surname || '(no surname)';
      if (!surnameMap.has(surname)) surnameMap.set(surname, { surname, color: lineColorForSurname(surname), count: 0 });
      surnameMap.get(surname).count += 1;
    });
    return { dataset, models, peopleById: peopleByJourneyId, events, travels, personAt, start, end, unresolved: [...unresolved.values()].map((item) => ({ place: item.place, owners: [...item.owners] })), surnames: [...surnameMap.values()].sort((a, b) => b.count - a.count || a.surname.localeCompare(b.surname)) };
  }

  function disposeObject3D(object) {
    object.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.filter(Boolean).forEach((material) => material.dispose());
    });
  }
  function orientToSurface(object, vector) {
    object.position.copy(vector);
    object.lookAt(vector.clone().multiplyScalar(2));
  }
  function createGraticule() {
    const group = new THREE.Group();
    const material = new THREE.LineBasicMaterial({ color: 0xb8d7f0, transparent: true, opacity: 0.2, depthWrite: false });
    for (let lat = -60; lat <= 60; lat += 20) {
      const points = [];
      for (let lon = -180; lon <= 180; lon += 4) points.push(latLonVector(lat, lon, 1.004));
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material));
    }
    for (let lon = -180; lon < 180; lon += 30) {
      const points = [];
      for (let lat = -80; lat <= 80; lat += 4) points.push(latLonVector(lat, lon, 1.005));
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material));
    }
    return group;
  }
  function pointInPolygon(lon, lat, polygon) {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const xi = polygon[i][0], yi = polygon[i][1];
      const xj = polygon[j][0], yj = polygon[j][1];
      if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function createLandDots() {
    const points = [];
    landPolygons.forEach((polygon) => {
      const lons = polygon.map((point) => point[0]);
      const lats = polygon.map((point) => point[1]);
      const minLon = Math.min(...lons), maxLon = Math.max(...lons);
      const minLat = Math.min(...lats), maxLat = Math.max(...lats);
      const step = Math.max(0.9, Math.min(1.9, (maxLon - minLon) / 44));
      for (let lon = minLon; lon <= maxLon; lon += step) {
        for (let lat = minLat; lat <= maxLat; lat += step) {
          if (pointInPolygon(lon, lat, polygon)) points.push(latLonVector(lat, lon, 1.004));
        }
      }
      for (let i = 0; i < polygon.length; i++) {
        const a = polygon[i];
        const b = polygon[(i + 1) % polygon.length];
        for (let t = 0; t <= 1; t += 0.026) points.push(latLonVector(a[1] + (b[1] - a[1]) * t, a[0] + (b[0] - a[0]) * t, 1.006));
      }
    });
    return new THREE.Points(new THREE.BufferGeometry().setFromPoints(points), new THREE.PointsMaterial({ color: 0x5276bb, size: 0.0085, transparent: true, opacity: 0.92, depthWrite: false }));
  }
  function createStars() {
    const points = [];
    for (let i = 0; i < 1800; i++) {
      const u = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
      const v = ((Math.sin(i * 78.233) * 19341.113) % 1 + 1) % 1;
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const radius = 18 + (i % 37) * 0.32;
      points.push(new THREE.Vector3(radius * Math.sin(phi) * Math.cos(theta), radius * Math.sin(phi) * Math.sin(theta), radius * Math.cos(phi)));
    }
    return new THREE.Points(new THREE.BufferGeometry().setFromPoints(points), new THREE.PointsMaterial({ color: 0xd8ecff, size: 0.022, transparent: true, opacity: 0.78, depthWrite: false }));
  }
  function createTravelLine(travel, active = false) {
    const points = [];
    for (let i = 0; i <= 80; i++) points.push(arcPointFor(travel, i / 80, 1.025));
    const material = travel.inferred
      ? new THREE.LineDashedMaterial({ color: active ? 0xc8d1e8 : 0x8d97b4, transparent: true, opacity: active ? 0.88 : 0.28, dashSize: 0.035, gapSize: 0.025 })
      : new THREE.LineBasicMaterial({ color: active ? 0x8df7ed : 0x6ee7d8, transparent: true, opacity: active ? 0.92 : 0.22 });
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material);
    if (travel.inferred) line.computeLineDistances();
    line.userData.travel = travel;
    return line;
  }
  function createSurfaceRing(placeRec, color = '#ffffff', radius = 0.074) {
    const vector = latLonVector(placeRec.lat, placeRec.lon, 1.055);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.0045, 8, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false }));
    orientToSurface(ring, vector);
    return ring;
  }
  function relationshipLabel(runtime, viewerId, personId) {
    if (!viewerId || viewerId === personId) return 'focus person';
    const viewer = runtime.peopleById.get(viewerId);
    const personItem = runtime.peopleById.get(personId);
    if (!viewer || !personItem) return '';
    if (viewer.parents.includes(personId)) return 'parent';
    if (personItem.parents.includes(viewerId)) return 'child';
    if (viewer.spouses.includes(personId)) return 'spouse';
    if (viewer.parents.some((parentId) => runtime.peopleById.get(parentId)?.parents.includes(personId))) return 'grandparent';
    if (personItem.parents.some((parentId) => runtime.peopleById.get(parentId)?.parents.includes(viewerId))) return 'grandchild';
    return '';
  }
  function formatJourneyTime(t) {
    return Number.isFinite(t) ? String(Math.floor(t)) : '';
  }
  function currentEventFor(runtime, time) {
    let current = runtime.events[0];
    for (const event of runtime.events) {
      if (event.t <= time + 0.001) current = event;
      else break;
    }
    return current;
  }

  function padTwo(value) {
    return String(value).padStart(2, '0');
  }
  function dateForOriginalJourney(value) {
    if (!value) return null;
    if (typeof value === 'object') {
      const from = dateForOriginalJourney(value.from);
      const to = dateForOriginalJourney(value.to);
      const original = value.original || value.label || null;
      if (from || to) return { ...(from ? { from } : {}), ...(to ? { to } : {}), ...(original ? { original } : {}) };
      return null;
    }

    const raw = String(value).trim();
    const clean = raw.toUpperCase().replace(/^@#D[^@]+@\s*/, '').replace(/\s+/g, ' ');
    const simpleDate = (part) => {
      const text = String(part || '').trim();
      const normalized = text.toUpperCase().replace(/^@#D[^@]+@\s*/, '').replace(/\s+/g, ' ');
      let match = normalized.match(/^(\d{3,4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/);
      if (match) {
        if (match[3]) return `${match[1]}-${padTwo(match[2])}-${padTwo(match[3])}`;
        if (match[2]) return `${match[1]}-${padTwo(match[2])}`;
        return match[1];
      }
      match = normalized.match(/^(\d{1,2})\s+([A-Z]{3})\s+(\d{3,4})$/);
      if (match && gedcomMonthIndex[match[2]]) return `${match[3]}-${padTwo(gedcomMonthIndex[match[2]])}-${padTwo(match[1])}`;
      match = normalized.match(/^([A-Z]{3})\s+(\d{3,4})$/);
      if (match && gedcomMonthIndex[match[1]]) return `${match[2]}-${padTwo(gedcomMonthIndex[match[1]])}`;
      match = normalized.match(/(\d{3,4})/);
      return match ? match[1] : null;
    };

    let range = clean.match(/^(?:BET|BETWEEN)\s+(.+?)\s+(?:AND|TO)\s+(.+)$/) || clean.match(/^FROM\s+(.+?)\s+TO\s+(.+)$/);
    if (range) {
      const from = simpleDate(range[1]);
      const to = simpleDate(range[2]);
      if (from || to) return { ...(from ? { from } : {}), ...(to ? { to } : {}), original: raw };
    }
    range = clean.match(/^BEF(?:ORE)?\s+(.+)$/);
    if (range) {
      const to = simpleDate(range[1]);
      if (to) return { to, original: raw };
    }
    range = clean.match(/^AFT(?:ER)?\s+(.+)$/);
    if (range) {
      const from = simpleDate(range[1]);
      if (from) return { from, original: raw };
    }
    range = clean.match(/^(ABT|ABOUT|CAL|EST|CIR|CA)\s+(.+)$/);
    if (range) {
      const date = simpleDate(range[2]);
      if (date) return { from: date, to: date, original: raw };
    }

    return simpleDate(clean);
  }
  function splitOriginalJourneyName(item) {
    const givenParts = String(item.given || '').trim().split(/\s+/).filter(Boolean);
    const displayParts = String(item.displayName || item.id || '').trim().split(/\s+/).filter(Boolean);
    const first = givenParts.shift() || displayParts.shift() || item.id;
    const middle = givenParts.length ? givenParts.join(' ') : null;
    const last = item.surname || displayParts.join(' ') || '';
    return { first, middle, last, maiden: item.surname || null };
  }
  function factForOriginalJourney(fact) {
    if (!fact) return null;
    const date = dateForOriginalJourney(fact.date);
    const place = fact.place || fact.to || fact.toPlace || '';
    const output = {
      ...(date ? { date } : {}),
      ...(place ? { place } : {}),
      ...(fact.confidence ? { confidence: fact.confidence } : { confidence: 'imported' }),
    };
    return output.date || output.place ? output : null;
  }
  function addOriginalJourneyPlace(places, place, lat, lon) {
    const rec = resolveJourneyPlace(place, lat, lon);
    if (!rec) return;
    const key = rec.key || normalizePlaceToken(rec.name);
    const aliases = [
      place,
      rec.name,
      rec.canonicalName,
      key.replace(/-/g, ' '),
      ...(rec.aliases || []),
    ].filter(Boolean);
    places[key] = {
      name: rec.canonicalName || rec.name,
      lat: rec.lat,
      lon: rec.lon,
      precision: rec.precision || 'city',
      aliases: [...new Set(aliases)],
    };
  }
  function buildOriginalJourneyData(dataset) {
    const people = {};
    const places = {};
    const byId = new Map(dataset.people.map((item) => [item.id, item]));
    const currentYear = new Date().getFullYear();

    for (const rec of placeGazetteer) addOriginalJourneyPlace(places, rec.name, rec.lat, rec.lon);

    function addFactPlace(fact) {
      if (!fact) return;
      addOriginalJourneyPlace(places, fact.place, fact.lat, fact.lon);
      addOriginalJourneyPlace(places, fact.from || fact.fromPlace, fact.fromLat, fact.fromLon);
      addOriginalJourneyPlace(places, fact.to || fact.toPlace, fact.toLat, fact.toLon);
    }

    for (const item of dataset.people) {
      addFactPlace(item.birth);
      addFactPlace(item.death);
      (item.residences || []).forEach(addFactPlace);
      (item.census || []).forEach(addFactPlace);
      (item.marriages || []).forEach((marriage) => {
        addFactPlace(marriage);
        addFactPlace(marriage.divorce);
      });
      (item.migrations || []).forEach(addFactPlace);
    }

    for (const item of dataset.people) {
      const parents = [...new Set(item.parents || [])].filter((id) => byId.has(id));
      const father = parents.find((id) => byId.get(id)?.sex === 'M') || parents[0] || null;
      const mother = parents.find((id) => id !== father && byId.get(id)?.sex === 'F') || parents.find((id) => id !== father) || null;
      const marriages = (item.marriages || [])
        .map((marriage) => {
          const fact = factForOriginalJourney(marriage);
          const spouse = marriage.spouse || marriage.spouseId || null;
          if (!fact && !spouse) return null;
          return {
            ...(fact || {}),
            ...(spouse ? { spouse } : {}),
            ...(marriage.divorce ? { divorce: factForOriginalJourney(marriage.divorce) || marriage.divorce } : {}),
          };
        })
        .filter(Boolean);
      const spouseIds = [
        ...(item.spouses || []),
        ...marriages.map((marriage) => marriage.spouse),
      ].filter(Boolean);
      const birthYear = parseJourneyDate(item.birth?.date)?.year;
      const living = !item.death && (birthYear == null || birthYear > currentYear - 110);
      people[item.id] = {
        id: item.id,
        name: splitOriginalJourneyName(item),
        sex: item.sex || '',
        father,
        mother,
        spouses: [...new Set(spouseIds)],
        birth: factForOriginalJourney(item.birth),
        death: factForOriginalJourney(item.death),
        residences: (item.residences || []).map(factForOriginalJourney).filter(Boolean),
        census: (item.census || []).map(factForOriginalJourney).filter(Boolean),
        marriages,
        facts: (item.migrations || []).map((fact) => ({
          type: 'immigration',
          ...(dateForOriginalJourney(fact.date) ? { date: dateForOriginalJourney(fact.date) } : {}),
          ...(fact.from || fact.fromPlace ? { fromPlace: fact.from || fact.fromPlace } : {}),
          ...(fact.to || fact.toPlace || fact.place ? { toPlace: fact.to || fact.toPlace || fact.place } : {}),
          ...(fact.vessel ? { vessel: fact.vessel } : {}),
          confidence: fact.confidence || 'imported',
        })),
        living,
        occupation: item.occupation || null,
      };
    }

    return {
      meta: {
        homePerson: byId.has(dataset.homePerson) ? dataset.homePerson : dataset.people[0]?.id || '',
        title: dataset.fileName || dataset.name || 'Roots Journey',
        sourceName: dataset.fileName || dataset.name || 'Roots GEDCOM',
        source: dataset.source || 'sample'
      },
      people,
      places,
    };
  }
  function renderJourney() {
    const dataset = buildJourneyDatasetFromRootsTree(tree);
    const data = buildOriginalJourneyData(dataset);
    const storageKey = `roots-journey-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(data));
    } catch (error) {
      console.warn('Unable to stage Journey data in sessionStorage.', error);
    }

    window.ROOTS_JOURNEY_IMPORT_GEDCOM = (text, fileName) => {
      try {
        importGedcomText(text, fileName);
        setDynamicCleanups();
        renderJourney();
      } catch (error) {
        console.error('Unable to import GEDCOM.', error);
        alert(error.message || 'Unable to import this GEDCOM.');
      }
    };
    window.ROOTS_JOURNEY_RESET_SAMPLE = () => {
      resetLocalTree();
      setDynamicCleanups();
      renderJourney();
    };
    window.ROOTS_JOURNEY_USE_IMPORTED = () => {
      if (!activateImportedTree()) {
        alert('Upload a GEDCOM first. Your imported tree will then stay available in this browser.');
        return;
      }
      setDynamicCleanups();
      renderJourney();
    };

    app.innerHTML = `
      <section class="journey-embed-section" aria-label="Journey player">
        <div class="journey-embed-shell">
          <iframe class="roots-original-journey-frame" title="Roots Journey" src="app/roots-original-journey-frame.html?key=${encodeURIComponent(storageKey)}" allow="fullscreen"></iframe>
        </div>
      </section>`;
    journeyCleanup = () => {
      try { sessionStorage.removeItem(storageKey); } catch (_) { /* ignored */ }
      delete window.ROOTS_JOURNEY_IMPORT_GEDCOM;
      delete window.ROOTS_JOURNEY_RESET_SAMPLE;
      delete window.ROOTS_JOURNEY_USE_IMPORTED;
    };
  }

  function renderJourneyInspired() {
    const dataset = buildJourneyDatasetFromRootsTree(tree);
    const runtime = buildJourneyRuntime(dataset);
    const events = runtime.events;
    const homePerson = runtime.peopleById.has(dataset.homePerson) ? dataset.homePerson : dataset.people[0]?.id;
    let viewerId = homePerson;
    let currentT = runtime.start;
    let playing = false;
    let speed = 1;
    let follow = true;
    let lastFeedKey = '';
    let lastCastKey = '';
    let started = false;
    let activeFocusId = null;
    const fullMonths = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const speedSteps = [0.25, 0.5, 1, 2, 4];
    const startYear = Math.floor(runtime.start);
    const endYear = Math.floor(runtime.end);
    const sourceName = dataset.fileName || dataset.name || 'Roots GEDCOM';
    const visibleCount = [...runtime.models.values()].filter((model) => model.visible).length;
    const migrationCount = runtime.travels.filter((travel) => !travel.inferred).length;

    app.innerHTML = `
      <section class="journey-canvas roots-journey-canvas" aria-label="Family Journey atlas">
        <div id="stage" class="journey-stage"></div>
        <div id="labels" class="journey-labels"></div>
        <div id="hud-top">
          <div class="left">
            <span class="journey-context">Family Journey · ${escapeHtml(sourceName)} · ${events.length} events</span>
          </div>
          <div class="right">
            <label class="chip-btn journey-load-chip">Load GEDCOM<input id="journeyGedcom" type="file" accept=".ged,.gedcom,text/plain"></label>
            <button class="chip-btn" id="journeySample" type="button">Sample</button>
            <button class="chip-btn" id="btn-viewer" type="button"></button>
            <button class="chip-btn" id="btn-cast" type="button">Cast</button>
            <button class="chip-btn active" id="btn-feed" type="button">Chronicle</button>
            <button class="chip-btn" id="btn-legend" type="button">Legend</button>
            <button class="chip-btn active" id="btn-follow" type="button">Cinematic camera</button>
          </div>
        </div>
        <div id="year-display">
          <div class="yr" id="yr">${startYear}</div>
          <div class="season" id="season"></div>
          <div class="alive" id="alive-count"></div>
        </div>
        <div id="banner">
          <div class="b-kind" id="banner-kind"></div>
          <div class="b-main" id="banner-main"></div>
          <div class="b-sub" id="banner-sub"></div>
        </div>
        <div id="cast" class="hidden">
          <h2>Living · <span id="cast-year"></span></h2>
          <div id="cast-list"></div>
        </div>
        <div id="feed">
          <h2>Chronicle</h2>
          <div id="feed-list"></div>
        </div>
        <div id="legend">
          <h3>Events</h3>
          <div class="lg-row"><span class="lg-glyph" style="color:${journeyColors.birth}">✦</span> Birth — golden bloom</div>
          <div class="lg-row"><span class="lg-glyph" style="color:${journeyColors.marriage}">❦</span> Marriage — thread joins</div>
          <div class="lg-row"><span class="lg-glyph" style="color:${journeyColors.death}">✝</span> Death — fading memorial</div>
          <div class="lg-row"><span class="lg-glyph" style="color:${journeyColors.migration}">➤</span> Migration — comet trail</div>
          <div class="lg-row"><span class="lg-glyph" style="color:${journeyColors.divorce}">⧉</span> Divorce — split marker</div>
          <div class="lg-row"><span class="lg-swatch" style="background:repeating-linear-gradient(90deg,${journeyColors.inferred} 0 3px,transparent 3px 6px)"></span> Route unknown</div>
          <h3>Confidence</h3>
          <div class="lg-row"><span class="lg-dot" style="background:#7cb08a"></span> Confirmed</div>
          <div class="lg-row"><span class="lg-dot" style="background:#d4a83a"></span> Probable</div>
          <div class="lg-row"><span class="lg-dot" style="background:#c47a52"></span> Uncertain</div>
          <h3>Family lines</h3>
          <div id="legend-lines">${runtime.surnames.slice(0, 18).map((line) => `<div class="lg-row"><span class="lg-dot" style="background:${line.color}"></span>${escapeHtml(line.surname)}<span class="lg-side">${line.count}</span></div>`).join('')}</div>
          <h3>Place resolution</h3>
          <div id="journeyUnresolved">${runtime.unresolved.length ? `${runtime.unresolved.length} unresolved places` : 'All event places resolved locally.'}</div>
        </div>
        <div id="person-card">
          <button class="pc-close" id="pc-close" type="button">x</button>
          <h3 id="pc-name"></h3>
          <div class="pc-line" id="pc-line"></div>
          <div id="pc-facts"></div>
          <button class="pc-open" id="pc-open" type="button">Open in tree</button>
        </div>
        <div id="hud-bottom">
          <div id="timeline-wrap">
            <div id="controls">
              <button class="ctl-btn" id="btn-restart" type="button" title="Restart from the beginning">⏮</button>
              <button class="ctl-btn primary" id="btn-play" type="button" title="Play / pause">▶</button>
              <button class="ctl-btn" id="btn-next" type="button" title="Jump to next event">⏭</button>
              <div class="speed-group" id="speeds">
                ${speedSteps.map((step) => `<button class="speed-btn ${step === 1 ? 'active' : ''}" data-speed="${step}" type="button">${step === 0.25 ? '¼×' : step === 0.5 ? '½×' : `${step}×`}</button>`).join('')}
              </div>
              <div id="ctl-spacer"></div>
              <div id="now-label">${startYear} – ${endYear}</div>
            </div>
            <div id="scrubber">
              <canvas id="scrub-canvas"></canvas>
              <div id="scrub-handle"></div>
              <div id="scrub-tip"></div>
            </div>
          </div>
        </div>
        <div id="intro">
          <div class="box">
            <h1>The Journey</h1>
            <div class="sub" id="intro-sub">From ${startYear} to today — ${visibleCount} documented lives, ${migrationCount} recorded migrations across the planet. Press play and watch the family story unfold, or scrub through time yourself.</div>
            <div class="who">
              <label for="viewer-select">This is the story of...</label>
              <select id="viewer-select">${dataset.people.slice(0, 250).map((item) => `<option value="${escapeHtml(item.id)}" ${item.id === viewerId ? 'selected' : ''}>${escapeHtml(item.displayName)}${item.birth?.date ? ` · b. ${escapeHtml(String(item.birth.date).match(/\d{3,4}/)?.[0] || '')}` : ''}</option>`).join('')}</select>
              <div class="who-hint">Every event is told relative to this person. Pick yourself, then replay the GEDCOM as a family journey.</div>
            </div>
            <button id="intro-play" type="button">▶ &nbsp;Begin in ${startYear}</button>
            <button class="skip" id="intro-skip" type="button">or explore freely</button>
          </div>
        </div>
      </section>`;

    const $ = (id) => document.getElementById(id);
    const stage = $('stage');
    const labelsRoot = $('labels');
    const feedEl = $('feed');
    const feedList = $('feed-list');
    const castEl = $('cast');
    const castList = $('cast-list');
    const legendEl = $('legend');
    const playButton = $('btn-play');
    const yrEl = $('yr');
    const seasonEl = $('season');
    const aliveEl = $('alive-count');
    const bannerEl = $('banner');
    const bannerKind = $('banner-kind');
    const bannerMain = $('banner-main');
    const bannerSub = $('banner-sub');
    const scrub = $('scrubber');
    const scrubCanvas = $('scrub-canvas');
    const scrubHandle = $('scrub-handle');
    const scrubTip = $('scrub-tip');
    const viewerSelect = $('viewer-select');
    const focusCard = $('person-card');

    $('journeyGedcom').addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      await importGedcomFile(file, () => {
        setDynamicCleanups();
        renderJourney();
      });
    });
    $('journeySample').addEventListener('click', () => {
      resetLocalTree();
      setDynamicCleanups();
      renderJourney();
    });

    function eventDateLabel(event) {
      return `${event.approx ? '≈ ' : ''}${event.dateLabel || event.year}`;
    }
    function eventSubject(event) {
      return event.personIds.map((id) => {
        const p = runtime.peopleById.get(id);
        const rel = relationshipLabel(runtime, viewerId, id);
        if (!p) return 'Unknown person';
        if (rel === 'focus person') return p.displayName;
        return rel ? `${rel} ${p.displayName}` : p.displayName;
      }).join(' & ');
    }
    function eventNarrative(event, html = false) {
      const wrap = (text) => html ? `<b>${escapeHtml(text)}</b>` : text;
      const subject = eventSubject(event);
      const place = event.placeRec?.name || event.place || '';
      const short = cityOf(place);
      if (event.type === 'birth') return `${wrap(subject)} is born${short && short !== 'Unknown' ? ` in ${escapeHtml(short)}` : ''}`;
      if (event.type === 'death') return `${wrap(subject)} dies${short && short !== 'Unknown' ? ` in ${escapeHtml(short)}` : ''}`;
      if (event.type === 'marriage') return `${wrap(subject)} marry${short && short !== 'Unknown' ? ` — ${escapeHtml(short)}` : ''}`;
      if (event.type === 'divorce') return `${wrap(subject)} divorce`;
      if (event.type === 'migration') return `${wrap(subject)} ${escapeHtml(event.routeLabel || `migrates to ${short}`)}`;
      if (event.type === 'inferred') return `${wrap(subject)} makes for ${escapeHtml(short)}`;
      if (event.type === 'residence' || event.type === 'census') return `${wrap(subject)} lives in ${escapeHtml(short)}`;
      return `${wrap(subject)} enters the record`;
    }
    function setPlaying(value) {
      playing = value;
      playButton.textContent = playing ? '❚❚' : '▶';
    }
    function setSpeed(value) {
      speed = value;
      document.querySelectorAll('.speed-btn').forEach((button) => button.classList.toggle('active', Number(button.dataset.speed) === value));
    }
    function nextEventAfter(time) {
      return events.find((event) => event.t > time + 0.001) || null;
    }
    function jumpTo(time) {
      currentT = Math.min(runtime.end, Math.max(runtime.start, time));
      bannerEl.classList.add('show');
      updateFrame(performance.now(), true);
    }
    function togglePanel(buttonId, panel) {
      const button = $(buttonId);
      button.addEventListener('click', () => {
        const hidden = panel.classList.toggle('hidden');
        button.classList.toggle('active', !hidden);
        if (panel === legendEl) legendEl.classList.toggle('show', !hidden);
      });
    }
    togglePanel('btn-cast', castEl);
    togglePanel('btn-feed', feedEl);
    $('btn-legend').addEventListener('click', () => {
      const show = legendEl.classList.toggle('show');
      $('btn-legend').classList.toggle('active', show);
    });
    $('btn-follow').addEventListener('click', () => {
      follow = !follow;
      $('btn-follow').classList.toggle('active', follow);
    });
    $('btn-viewer').addEventListener('click', () => {
      setPlaying(false);
      $('intro-play').innerHTML = `▶ &nbsp;Restart from ${startYear}`;
      $('intro-skip').textContent = 'continue where you left off';
      $('intro').classList.remove('gone');
    });
    viewerSelect.addEventListener('change', () => {
      viewerId = viewerSelect.value;
      updateViewer();
      updatePanels(true);
    });
    $('intro-play').addEventListener('click', () => {
      $('intro').classList.add('gone');
      started = true;
      currentT = runtime.start;
      setPlaying(true);
    });
    $('intro-skip').addEventListener('click', () => {
      $('intro').classList.add('gone');
      if (!started) currentT = runtime.end;
      started = true;
      setPlaying(false);
      updateFrame(performance.now(), true);
    });
    playButton.addEventListener('click', () => setPlaying(!playing));
    $('btn-restart').addEventListener('click', () => {
      currentT = runtime.start;
      setPlaying(true);
      updateFrame(performance.now(), true);
    });
    $('btn-next').addEventListener('click', () => {
      const event = nextEventAfter(currentT);
      if (event) jumpTo(event.t - 0.25);
    });
    document.querySelectorAll('.speed-btn').forEach((button) => button.addEventListener('click', () => setSpeed(Number(button.dataset.speed))));
    $('pc-close').addEventListener('click', () => setFocus(null));
    $('pc-open').addEventListener('click', () => {
      if (activeFocusId && peopleById.has(activeFocusId)) {
        selectedPersonId = activeFocusId;
        setView('tree');
      }
    });

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05070f);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 200);
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x05070f, 1);
    stage.appendChild(renderer.domElement);

    const globeGroup = new THREE.Group();
    scene.add(globeGroup);
    scene.add(createStars());
    const globeMat = new THREE.ShaderMaterial({
      vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vN; varying vec3 vV; void main(){ float fr=pow(1.0-abs(dot(vN,vV)),2.6); vec3 base=vec3(0.030,0.043,0.085); vec3 rim=vec3(0.22,0.34,0.62); gl_FragColor=vec4(base+rim*fr*0.9,1.0); }`
    });
    globeGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.996, 128, 128), globeMat));
    globeGroup.add(createLandDots());
    globeGroup.add(new THREE.Mesh(new THREE.SphereGeometry(1.1, 96, 96), new THREE.MeshBasicMaterial({ color: 0x4b73d9, transparent: true, opacity: 0.22, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false })));

    const routeGroup = new THREE.Group();
    const personGroup = new THREE.Group();
    const effectGroup = new THREE.Group();
    globeGroup.add(routeGroup, personGroup, effectGroup);
    const routeLines = runtime.travels.map((travel) => {
      const line = createTravelLine(travel);
      routeGroup.add(line);
      return line;
    });
    const textureCache = new Map();
    function glowTexture(color) {
      if (textureCache.has(color)) return textureCache.get(color);
      const canvas = document.createElement('canvas');
      canvas.width = 64; canvas.height = 64;
      const ctx = canvas.getContext('2d');
      const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      gradient.addColorStop(0, '#ffffff');
      gradient.addColorStop(0.28, color);
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 64, 64);
      const texture = new THREE.CanvasTexture(canvas);
      textureCache.set(color, texture);
      return texture;
    }
    const personSprites = new Map();
    runtime.models.forEach((model) => {
      if (!model.visible) return;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(model.color), transparent: true, depthWrite: false, opacity: 0 }));
      sprite.scale.setScalar(0.038);
      sprite.visible = false;
      personSprites.set(model.id, sprite);
      personGroup.add(sprite);
    });

    const cam = { theta: 0, phi: Math.PI / 2, dist: 3.35, tTheta: 0, tPhi: Math.PI / 2, tDist: 3.1, holdUntil: 0 };
    function aimAtVec(vector, dist = 2.3) {
      const normal = vector.clone().normalize();
      const phi = Math.acos(Math.max(-1, Math.min(1, normal.y)));
      let theta = Math.atan2(normal.z, normal.x);
      let delta = theta - (cam.tTheta % (Math.PI * 2));
      delta = ((delta + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      cam.tTheta += delta;
      cam.tPhi = Math.min(Math.PI - 0.24, Math.max(0.24, phi));
      cam.tDist = dist;
    }
    let dragging = false, lastX = 0, lastY = 0;
    renderer.domElement.addEventListener('pointerdown', (event) => {
      dragging = true; lastX = event.clientX; lastY = event.clientY;
      renderer.domElement.setPointerCapture(event.pointerId);
    });
    renderer.domElement.addEventListener('pointermove', (event) => {
      if (!dragging) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX; lastY = event.clientY;
      const k = 0.0042 * (cam.dist - 0.9);
      cam.tTheta += dx * k;
      cam.tPhi = Math.min(Math.PI - 0.24, Math.max(0.24, cam.tPhi - dy * k));
      cam.holdUntil = performance.now() + 6000;
    });
    renderer.domElement.addEventListener('pointerup', () => { dragging = false; });
    renderer.domElement.addEventListener('wheel', (event) => {
      event.preventDefault();
      cam.tDist = Math.min(6, Math.max(1.45, cam.tDist * (1 + event.deltaY * 0.0011)));
      cam.holdUntil = performance.now() + 6000;
    }, { passive: false });

    function resizeRenderer() {
      const rect = stage.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      drawScrubber();
    }
    function drawScrubber() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, scrub.clientWidth);
      const height = Math.max(1, scrub.clientHeight);
      scrubCanvas.width = width * dpr;
      scrubCanvas.height = height * dpr;
      const ctx = scrubCanvas.getContext('2d');
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);
      const x = (t) => ((t - runtime.start) / Math.max(1, runtime.end - runtime.start)) * width;
      const baseY = height - 14;
      const counts = {};
      events.forEach((event) => { counts[Math.floor(event.t)] = (counts[Math.floor(event.t)] || 0) + 1; });
      const maxCount = Math.max(1, ...Object.values(counts));
      Object.entries(counts).forEach(([year, count]) => {
        const h = 6 + (baseY - 16) * (count / maxCount) * 0.85;
        ctx.fillStyle = 'rgba(232,196,122,.52)';
        ctx.fillRect(x(Number(year) + 0.5) - 1.25, baseY - h, 2.5, h);
      });
      ctx.strokeStyle = 'rgba(122,138,180,.44)';
      ctx.beginPath(); ctx.moveTo(0, baseY + 0.5); ctx.lineTo(width, baseY + 0.5); ctx.stroke();
      ctx.fillStyle = 'rgba(141,151,180,.9)';
      ctx.font = '10px Avenir Next, system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (let year = Math.ceil(runtime.start / 10) * 10; year <= runtime.end; year += 10) {
        const big = year % 50 === 0;
        ctx.strokeStyle = big ? 'rgba(122,138,180,.55)' : 'rgba(122,138,180,.28)';
        ctx.beginPath(); ctx.moveTo(x(year) + 0.5, baseY); ctx.lineTo(x(year) + 0.5, baseY + (big ? 6 : 4)); ctx.stroke();
        if (big) ctx.fillText(String(year), x(year), baseY + 14);
      }
    }
    function scrubTimeFromEvent(event) {
      const rect = scrub.getBoundingClientRect();
      const fraction = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      return runtime.start + fraction * (runtime.end - runtime.start);
    }
    let scrubbing = false;
    scrub.addEventListener('pointerdown', (event) => {
      scrubbing = true;
      setPlaying(false);
      currentT = scrubTimeFromEvent(event);
      scrub.setPointerCapture(event.pointerId);
      updateFrame(performance.now(), true);
    });
    scrub.addEventListener('pointermove', (event) => {
      const rect = scrub.getBoundingClientRect();
      const t = scrubTimeFromEvent(event);
      scrubTip.style.display = 'block';
      scrubTip.style.left = `${event.clientX - rect.left}px`;
      scrubTip.textContent = String(Math.floor(t));
      if (scrubbing) { currentT = t; updateFrame(performance.now(), true); }
    });
    scrub.addEventListener('pointerleave', () => { scrubTip.style.display = 'none'; });
    scrub.addEventListener('pointerup', () => { scrubbing = false; });

    const labelPool = new Map();
    function labelFor(model) {
      if (labelPool.has(model.id)) return labelPool.get(model.id);
      const div = document.createElement('div');
      div.className = 'plabel';
      div.innerHTML = `<span class="dot" style="background:${model.color}"></span><span class="nm">${escapeHtml(model.person.displayName)}</span><span class="age"></span><span class="rel"></span>`;
      const relation = relationshipLabel(runtime, viewerId, model.id);
      div.querySelector('.rel').textContent = relation === 'focus person' ? 'this is you' : relation;
      div.addEventListener('click', () => setFocus(model.id));
      labelsRoot.appendChild(div);
      labelPool.set(model.id, div);
      return div;
    }
    function updateViewer() {
      const viewer = runtime.peopleById.get(viewerId);
      $('btn-viewer').textContent = `You: ${viewer?.given?.split(' ')[0] || viewer?.displayName?.split(' ')[0] || 'Viewer'}`;
      labelPool.forEach((label, id) => {
        const relation = relationshipLabel(runtime, viewerId, id);
        label.querySelector('.rel').textContent = relation === 'focus person' ? 'this is you' : relation;
      });
    }
    function setFocus(id) {
      activeFocusId = id;
      if (!id) { focusCard.classList.remove('show'); return; }
      const model = runtime.models.get(id);
      if (!model) return;
      const p = model.person;
      $('pc-name').textContent = p.displayName;
      $('pc-line').textContent = [p.surname ? `${p.surname} line` : '', relationshipLabel(runtime, viewerId, id)].filter(Boolean).join(' · ');
      const facts = [];
      if (p.birth) facts.push(`<div class="pc-fact"><span class="g">✦</span>${escapeHtml([eventYearLabel(p.birth.date), cityOf(p.birth.place)].filter(Boolean).join(' — '))}</div>`);
      (p.marriages || []).forEach((marriage) => facts.push(`<div class="pc-fact"><span class="g">❦</span>${escapeHtml([eventYearLabel(marriage.date), cityOf(marriage.place)].filter(Boolean).join(' — '))}</div>`));
      model.travels.filter((travel) => !travel.inferred).forEach((travel) => facts.push(`<div class="pc-fact"><span class="g">➤</span>${escapeHtml(`${cityOf(travel.fromRec?.name)} → ${cityOf(travel.toRec?.name)}`)}</div>`));
      if (p.death) facts.push(`<div class="pc-fact"><span class="g">✝</span>${escapeHtml([eventYearLabel(p.death.date), cityOf(p.death.place)].filter(Boolean).join(' — '))}</div>`);
      $('pc-facts').innerHTML = facts.join('') || '<div class="pc-fact"><span class="g">◈</span>No dated facts yet</div>';
      focusCard.classList.add('show');
      const pos = runtime.personAt(model, currentT);
      if (pos.vec) aimAtVec(pos.vec, 2.1);
    }
    function updateRoutes() {
      routeLines.forEach((line) => {
        const travel = line.userData.travel;
        const active = currentT >= travel.t0 && currentT <= travel.t1;
        const past = currentT > travel.t1;
        line.visible = currentT >= travel.t0 - 0.2;
        line.material.opacity = active ? 0.95 : past ? (travel.inferred ? 0.16 : 0.38) : 0;
      });
    }
    function updatePeopleAndLabels() {
      const visibleLabels = new Set();
      const width = renderer.domElement.clientWidth || stage.clientWidth;
      const height = renderer.domElement.clientHeight || stage.clientHeight;
      const placed = [];
      let aliveCount = 0;
      runtime.models.forEach((model) => {
        const sprite = personSprites.get(model.id);
        if (!sprite) return;
        const alive = currentT >= model.appearT && currentT <= model.endT;
        const position = runtime.personAt(model, currentT);
        if (!alive || !position.vec) {
          sprite.visible = false;
          const label = labelPool.get(model.id);
          if (label) label.style.opacity = '0';
          return;
        }
        aliveCount += 1;
        sprite.visible = true;
        sprite.position.copy(position.vec.clone().normalize().multiplyScalar(position.moving ? 1.06 : 1.018));
        sprite.material.opacity = activeFocusId && activeFocusId !== model.id ? 0.28 : 0.95;
        sprite.scale.setScalar(position.moving ? 0.054 : activeFocusId === model.id ? 0.058 : 0.038);
        const projected = sprite.position.clone();
        const facing = projected.dot(camera.position) > projected.lengthSq() * 0.82;
        const label = labelFor(model);
        if (!facing) { label.style.opacity = '0'; return; }
        projected.project(camera);
        let x = (projected.x + 1) / 2 * width;
        let y = (1 - projected.y) / 2 * height - 14;
        if (x < -70 || x > width + 70 || y < -30 || y > height + 30) { label.style.opacity = '0'; return; }
        let tries = 0;
        while (tries < 6 && placed.some((rect) => Math.abs(rect.x - x) < 120 && Math.abs(rect.y - y) < 34)) { y -= 34; tries += 1; }
        if (tries >= 6) { label.style.opacity = '0'; return; }
        placed.push({ x, y });
        visibleLabels.add(model.id);
        label.style.opacity = activeFocusId && activeFocusId !== model.id ? '0.35' : '1';
        label.style.left = `${x}px`;
        label.style.top = `${y}px`;
        label.classList.toggle('focused', activeFocusId === model.id);
        label.querySelector('.age').textContent = model.birth?.dateInfo ? Math.max(0, Math.floor(currentT - model.birth.dateInfo.t)) : '';
      });
      labelPool.forEach((label, id) => { if (!visibleLabels.has(id)) label.style.opacity = '0'; });
      aliveEl.innerHTML = aliveCount ? `<b>${aliveCount}</b> in the story` : '';
    }
    function updateEffects(activeEvent, now) {
      while (effectGroup.children.length) disposeObject3D(effectGroup.children.pop());
      if (!activeEvent) return;
      if (activeEvent.placeRec) {
        const phase = 0.6 + 0.35 * Math.sin(now / 300);
        effectGroup.add(createSurfaceRing(activeEvent.placeRec, activeEvent.color, activeEvent.type === 'death' ? 0.062 * phase : 0.082 * phase));
      }
      if (activeEvent.travelRef && currentT >= activeEvent.travelRef.t0 && currentT <= activeEvent.travelRef.t1) {
        const progress = (currentT - activeEvent.travelRef.t0) / Math.max(0.001, activeEvent.travelRef.t1 - activeEvent.travelRef.t0);
        const comet = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(journeyColors.migration), transparent: true, depthWrite: false, opacity: 0.95, blending: THREE.AdditiveBlending }));
        comet.scale.setScalar(0.085);
        comet.position.copy(arcPointFor(activeEvent.travelRef, progress, 1.04));
        effectGroup.add(comet);
      }
    }
    function updatePanels(force = false) {
      const active = currentEventFor(runtime, currentT);
      const key = `${Math.floor(currentT * 3)}:${active?.index}:${viewerId}`;
      if (!force && key === lastFeedKey) return;
      lastFeedKey = key;
      const introOpen = !$('intro').classList.contains('gone');
      if (active && !introOpen) {
        bannerKind.textContent = `${eventDateLabel(active)} · ${active.type}`;
        bannerMain.textContent = eventNarrative(active, false).replace(/<[^>]*>/g, '');
        bannerSub.textContent = [active.placeRec?.name || active.place, active.confidence, active.approx ? 'approximate date' : ''].filter(Boolean).join(' · ');
        bannerEl.classList.add('show');
      } else {
        bannerEl.classList.remove('show');
      }
      feedList.innerHTML = events.map((event) => `<div class="feed-item ${event.t <= currentT ? 'past' : ''} ${event.index === active?.index ? 'current' : ''}" data-event="${event.index}">
        <div class="fi-year ${event.approx ? 'approx' : ''}">${event.approx ? '~' : ''}${event.year}</div>
        <div class="fi-glyph" style="color:${event.color}">${escapeHtml(event.glyph)}</div>
        <div class="fi-text">${eventNarrative(event, true)}<div class="fi-place">${escapeHtml([event.placeRec?.name || event.place, event.confidence].filter(Boolean).join(' · '))}</div></div>
      </div>`).join('');
      feedList.querySelectorAll('[data-event]').forEach((item) => item.addEventListener('click', () => jumpTo(events[Number(item.dataset.event)].t - 0.15)));
      feedList.querySelector('.current')?.scrollIntoView({ block: 'nearest' });

      const castKey = `${Math.floor(currentT * 2)}:${viewerId}:${activeFocusId || ''}`;
      if (force || castKey !== lastCastKey) {
        lastCastKey = castKey;
        const groups = new Map();
        runtime.models.forEach((model) => {
          if (!model.visible || currentT < model.appearT || currentT > model.endT) return;
          const pos = runtime.personAt(model, currentT);
          if (!pos.vec) return;
          const place = pos.moving ? `En route to ${cityOf(pos.travel?.toRec?.name)}` : (pos.placeRec?.name || 'Location unknown');
          if (!groups.has(place)) groups.set(place, []);
          groups.get(place).push({ model, moving: pos.moving });
        });
        castList.innerHTML = [...groups.entries()].sort((a, b) => b[1].length - a[1].length).map(([place, list]) => `<div class="cast-place">${escapeHtml(place)}</div>${list.map(({ model, moving }) => `<div class="cast-person ${moving ? 'moving' : ''} ${activeFocusId === model.id ? 'focused' : ''}" data-person="${escapeHtml(model.id)}"><span class="dot" style="background:${model.color}"></span>${escapeHtml(model.person.displayName)}<span class="age">${model.birth?.dateInfo ? Math.max(0, Math.floor(currentT - model.birth.dateInfo.t)) : ''}</span></div>`).join('')}`).join('');
        castList.querySelectorAll('[data-person]').forEach((item) => item.addEventListener('click', () => setFocus(item.dataset.person)));
      }
    }
    function updateFrame(now, force = false) {
      const dt = Math.min(0.1, ((now - (updateFrame.last || now)) / 1000) || 0);
      updateFrame.last = now;
      if (playing && !scrubbing) {
        currentT += dt * 2.4 * speed;
        if (currentT > runtime.end) { currentT = runtime.end; setPlaying(false); }
      }
      const active = currentEventFor(runtime, currentT);
      const introOpen = !$('intro').classList.contains('gone');
      if (active?.placeRec && follow && now > cam.holdUntil) aimAtVec(latLonVector(active.placeRec.lat, active.placeRec.lon, 1), 2.25);
      if (!playing && now > cam.holdUntil + 2500 && !scrubbing) cam.tTheta += dt * 0.02;
      const ease = 1 - Math.exp(-dt * 3.2);
      cam.theta += (cam.tTheta - cam.theta) * ease;
      cam.phi += (cam.tPhi - cam.phi) * ease;
      cam.dist += (cam.tDist - cam.dist) * ease;
      camera.position.set(cam.dist * Math.sin(cam.phi) * Math.cos(cam.theta), cam.dist * Math.cos(cam.phi), cam.dist * Math.sin(cam.phi) * Math.sin(cam.theta));
      camera.lookAt(0, 0, 0);
      updateRoutes();
      if (introOpen) {
        personSprites.forEach((sprite) => { sprite.visible = false; });
        labelPool.forEach((label) => { label.style.opacity = '0'; });
        aliveEl.innerHTML = '';
      } else {
        updatePeopleAndLabels();
      }
      updateEffects(introOpen ? null : active, now);
      const year = Math.floor(currentT);
      yrEl.textContent = String(year);
      seasonEl.textContent = fullMonths[Math.min(11, Math.max(0, Math.floor((currentT - year) * 12)))] || '';
      const left = ((currentT - runtime.start) / Math.max(1, runtime.end - runtime.start)) * scrub.clientWidth;
      scrubHandle.style.left = `${left}px`;
      if (force || Math.floor(now / 260) !== updatePanels.last) {
        updatePanels.last = Math.floor(now / 260);
        updatePanels(force);
      }
      renderer.render(scene, camera);
      journeyFrame = requestAnimationFrame(updateFrame);
    }

    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resizeRenderer) : null;
    observer?.observe(stage);
    window.addEventListener('resize', resizeRenderer);
    updateViewer();
    resizeRenderer();
    if (events[0]?.placeRec) aimAtVec(latLonVector(events[0].placeRec.lat, events[0].placeRec.lon, 1), 3.1);
    cam.theta = cam.tTheta; cam.phi = cam.tPhi; cam.dist = 3.4;
    updateFrame(performance.now(), true);
    journeyCleanup = () => {
      observer?.disconnect();
      window.removeEventListener('resize', resizeRenderer);
      disposeObject3D(scene);
      renderer.dispose();
      renderer.domElement.remove();
    };
  }

  function renderJourneyLegacy() {
    const dataset = buildJourneyDatasetFromRootsTree(tree);
    const runtime = buildJourneyRuntime(dataset);
    const minValue = Math.floor(runtime.start * 100);
    const maxValue = Math.ceil(runtime.end * 100);
    let currentT = runtime.events.at(-1)?.t || runtime.end;
    let playing = false;
    let speed = 12;
    let follow = true;
    let activeEventIndex = -1;
    let lastFeedKey = '';
    let lastCastKey = '';
    let lastPointKey = '';
    const homePerson = runtime.peopleById.has(dataset.homePerson) ? dataset.homePerson : dataset.people[0]?.id;
    let viewerId = homePerson;
    app.innerHTML = `
      <section class="journey-app">
        <header class="journey-command panel">
          <div>
            <p class="eyebrow">Journey</p>
            <h2>Play an upgraded GEDCOM on the globe</h2>
            <p class="lede compact-lede journey-command-lede">The payoff screen: dated and placed GEDCOM facts become births, marriages, residences, migrations, deaths, inferred moves, and unresolved-place prompts.</p>
          </div>
          <div class="journey-actions">
            <label class="journey-file-button">Load GEDCOM<input id="journeyGedcom" type="file" accept=".ged,.gedcom,text/plain"></label>
            <button id="journeySample" class="ghost" type="button">Sample tree</button>
          </div>
        </header>
        <section class="journey-player panel">
          <div class="journey-player-bar">
            <label><span>Viewer</span><select id="journeyViewer">${dataset.people.slice(0, 250).map((item) => `<option value="${escapeHtml(item.id)}" ${item.id === viewerId ? 'selected' : ''}>${escapeHtml(item.displayName)}</option>`).join('')}</select></label>
            <div class="journey-metrics"><strong>${runtime.events.length}</strong><span>events</span></div>
            <div class="journey-metrics"><strong>${runtime.travels.length}</strong><span>routes</span></div>
            <div class="journey-metrics ${runtime.unresolved.length ? 'warn' : ''}"><strong>${runtime.unresolved.length}</strong><span>unresolved</span></div>
            <div class="journey-source-name">${escapeHtml(dataset.fileName || dataset.name)}</div>
          </div>
          <div class="journey-stage-shell">
            <div id="globe" class="journey-globe" aria-label="Three.js globe showing family events over time"></div>
            <div class="journey-stage-tools" aria-label="Journey panels">
              <button class="active" data-panel-toggle="feed" type="button">Feed</button>
              <button class="active" data-panel-toggle="cast" type="button">Cast</button>
              <button class="active" data-panel-toggle="legend" type="button">Legend</button>
              <label class="journey-follow"><input id="journeyFollow" type="checkbox" checked> Follow</label>
            </div>
            <div class="journey-banner" id="journeyBanner"></div>
            <aside class="journey-floating-panel journey-feed-panel" data-panel="feed"><p class="eyebrow">Feed</p><div id="journeyFeed" class="journey-feed-list"></div></aside>
            <aside class="journey-floating-panel journey-cast-panel" data-panel="cast"><p class="eyebrow">Cast</p><div id="journeyCast" class="journey-cast-list"></div></aside>
            <aside class="journey-floating-panel journey-legend-panel" data-panel="legend"><p class="eyebrow">Legend</p><div class="journey-legend">${Object.entries(journeyColors).map(([type, color]) => `<span><i style="background:${color}"></i>${type}</span>`).join('')}</div><div id="journeyLines" class="journey-lines"></div><div id="journeyUnresolved" class="journey-unresolved"></div></aside>
          </div>
          <div class="journey-scrubber">
            <button id="journeyPlay" class="primary" type="button">Play</button>
            <button id="journeyRestart" class="ghost" type="button">Restart</button>
            <label><span>Speed</span><select id="journeySpeed"><option value="5">Slow</option><option value="12" selected>Normal</option><option value="28">Fast</option></select></label>
            <div class="journey-time"><strong id="journeyYear">${formatJourneyTime(currentT)}</strong><span id="journeyDateLabel"></span></div>
            <input id="journeyRange" class="timeline" type="range" min="${minValue}" max="${maxValue}" value="${Math.round(currentT * 100)}" aria-label="Journey timeline">
          </div>
          <div class="journey-ticks" id="journeyTicks">${runtime.events.slice(0, 240).map((event) => {
            const left = ((event.t - runtime.start) / Math.max(1, runtime.end - runtime.start)) * 100;
            return `<button type="button" style="left:${left.toFixed(2)}%;--tick-color:${event.color}" data-event-index="${event.index}" title="${escapeHtml(event.dateLabel || event.year)} - ${escapeHtml(event.label)}"></button>`;
          }).join('')}</div>
        </section>
      </section>`;

    const host = document.getElementById('globe');
    const slider = document.getElementById('journeyRange');
    const play = document.getElementById('journeyPlay');
    const restart = document.getElementById('journeyRestart');
    const speedSelect = document.getElementById('journeySpeed');
    const followInput = document.getElementById('journeyFollow');
    const yearLabel = document.getElementById('journeyYear');
    const dateLabel = document.getElementById('journeyDateLabel');
    const banner = document.getElementById('journeyBanner');
    const feed = document.getElementById('journeyFeed');
    const cast = document.getElementById('journeyCast');
    const lines = document.getElementById('journeyLines');
    const unresolvedPanel = document.getElementById('journeyUnresolved');
    const viewerSelect = document.getElementById('journeyViewer');

    document.getElementById('journeyGedcom').addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      await importGedcomFile(file, () => {
        setDynamicCleanups();
        renderJourney();
      });
    });
    document.getElementById('journeySample').addEventListener('click', () => {
      resetLocalTree();
      setDynamicCleanups();
      renderJourney();
    });
    viewerSelect.addEventListener('change', () => { viewerId = viewerSelect.value; updateText(true); });
    play.addEventListener('click', () => { playing = !playing; play.textContent = playing ? 'Pause' : 'Play'; });
    restart.addEventListener('click', () => { currentT = runtime.start; slider.value = String(Math.round(currentT * 100)); updateFrame(performance.now(), true); });
    speedSelect.addEventListener('change', () => { speed = Number(speedSelect.value); });
    followInput.addEventListener('change', () => { follow = followInput.checked; });
    slider.addEventListener('input', () => { currentT = Number(slider.value) / 100; updateFrame(performance.now(), true); });
    document.querySelectorAll('[data-panel-toggle]').forEach((button) => button.addEventListener('click', () => {
      const name = button.dataset.panelToggle;
      const panel = document.querySelector(`[data-panel="${name}"]`);
      panel.classList.toggle('is-hidden');
      button.classList.toggle('active', !panel.classList.contains('is-hidden'));
    }));
    document.querySelectorAll('#journeyTicks [data-event-index]').forEach((button) => button.addEventListener('click', () => {
      const event = runtime.events[Number(button.dataset.eventIndex)];
      currentT = event.t;
      slider.value = String(Math.round(currentT * 100));
      updateFrame(performance.now(), true);
    }));

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05070f, 0.05);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.set(0, 0.08, 3.2);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x05070f, 1);
    host.appendChild(renderer.domElement);
    const ambient = new THREE.AmbientLight(0x96bed4, 1.35);
    const key = new THREE.DirectionalLight(0xffffff, 2.7);
    key.position.set(-2.2, 2.3, 3.6);
    const rim = new THREE.DirectionalLight(0x5ca7ff, 1.65);
    rim.position.set(2.4, -0.9, -2.2);
    scene.add(ambient, key, rim);
    const stars = createStars();
    scene.add(stars);
    const globeGroup = new THREE.Group();
    scene.add(globeGroup);
    globeGroup.add(new THREE.Mesh(new THREE.SphereGeometry(1, 128, 128), new THREE.MeshStandardMaterial({ color: 0x154b65, roughness: 0.95, metalness: 0.02, emissive: 0x071723, emissiveIntensity: 0.42 })));
    globeGroup.add(createGraticule());
    globeGroup.add(createLandDots());
    globeGroup.add(new THREE.Mesh(new THREE.SphereGeometry(1.08, 96, 96), new THREE.MeshBasicMaterial({ color: 0x62b7ff, transparent: true, opacity: 0.16, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false })));
    const routeGroup = new THREE.Group();
    const personGroup = new THREE.Group();
    const eventGroup = new THREE.Group();
    const effectGroup = new THREE.Group();
    globeGroup.add(routeGroup, eventGroup, personGroup, effectGroup);

    const personMeshes = new Map();
    runtime.models.forEach((model) => {
      if (!model.visible) return;
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 14), new THREE.MeshBasicMaterial({ color: model.color, transparent: true, opacity: 0, depthWrite: false }));
      mesh.visible = false;
      personMeshes.set(model.id, mesh);
      personGroup.add(mesh);
    });
    const routeLines = runtime.travels.map((travel) => {
      const line = createTravelLine(travel);
      routeGroup.add(line);
      return line;
    });
    const eventPoints = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 0.025, vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false }));
    eventGroup.add(eventPoints);

    lines.innerHTML = runtime.surnames.slice(0, 14).map((line) => `<div class="journey-line-row"><i style="background:${line.color}"></i><span>${escapeHtml(line.surname)}</span><b>${line.count}</b></div>`).join('');
    unresolvedPanel.innerHTML = runtime.unresolved.length
      ? `<details><summary>${runtime.unresolved.length} unresolved places</summary>${runtime.unresolved.slice(0, 18).map((item) => `<p>${escapeHtml(item.place)}${item.owners.length ? `<span>${escapeHtml(item.owners.slice(0, 3).join(', '))}</span>` : ''}</p>`).join('')}</details>`
      : '<p class="journey-ok">All event places resolved locally.</p>';

    function resizeRenderer() {
      const rect = host.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    }
    function clearGroup(group) {
      while (group.children.length) {
        const child = group.children.pop();
        disposeObject3D(child);
      }
    }
    function updateEventPoints() {
      const visible = runtime.events.filter((event) => event.t <= currentT && event.placeRec).slice(-650);
      const key = visible.length ? `${visible.length}:${visible.at(-1).index}` : '0';
      if (key === lastPointKey) return;
      lastPointKey = key;
      const positions = [];
      const colors = [];
      visible.forEach((event) => {
        const vector = latLonVector(event.placeRec.lat, event.placeRec.lon, 1.052);
        positions.push(vector.x, vector.y, vector.z);
        const color = new THREE.Color(event.color);
        colors.push(color.r, color.g, color.b);
      });
      eventPoints.geometry.dispose();
      eventPoints.geometry = new THREE.BufferGeometry();
      eventPoints.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      eventPoints.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    }
    function rebuildEffects(event, time) {
      if (!event || activeEventIndex === event.index) return;
      activeEventIndex = event.index;
      clearGroup(effectGroup);
      if (event.travelRef) {
        const arc = createTravelLine(event.travelRef, true);
        effectGroup.add(arc);
        const comet = new THREE.Mesh(new THREE.SphereGeometry(0.035, 18, 18), new THREE.MeshBasicMaterial({ color: event.color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
        comet.userData.travel = event.travelRef;
        comet.userData.event = event;
        effectGroup.add(comet);
      }
      if (event.placeRec) effectGroup.add(createSurfaceRing(event.placeRec, event.color, event.type === 'death' ? 0.065 : 0.08));
      if (event.type === 'marriage' && event.personIds.length >= 2) {
        const a = runtime.models.get(event.personIds[0]);
        const b = runtime.models.get(event.personIds[1]);
        const ap = a && runtime.personAt(a, time).vec;
        const bp = b && runtime.personAt(b, time).vec;
        if (ap && bp) effectGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([ap, bp]), new THREE.LineBasicMaterial({ color: 0xffbf78, transparent: true, opacity: 0.82 })));
      }
    }
    function updateRoutes() {
      routeLines.forEach((line) => {
        const travel = line.userData.travel;
        const active = currentT >= travel.t0 && currentT <= travel.t1;
        const past = currentT > travel.t1;
        line.visible = currentT >= travel.t0 - 1.4;
        line.material.opacity = active ? 0.72 : past ? (travel.inferred ? 0.16 : 0.22) : 0.045;
      });
    }
    function updatePeople() {
      runtime.models.forEach((model) => {
        const mesh = personMeshes.get(model.id);
        if (!mesh) return;
        const alive = currentT >= model.appearT && currentT <= model.endT;
        const position = runtime.personAt(model, currentT);
        mesh.visible = Boolean(alive && position.vec);
        if (!mesh.visible) return;
        mesh.position.copy(position.vec.clone().normalize().multiplyScalar(position.moving ? 1.055 : 1.04));
        const birthFade = Math.min(1, Math.max(0.2, (currentT - model.appearT) / 2));
        const deathFade = model.death?.dateInfo ? Math.min(1, Math.max(0.18, (model.endT - currentT) / 2)) : 1;
        mesh.material.opacity = Math.min(birthFade, deathFade);
        mesh.scale.setScalar(position.moving ? 1.45 : 1);
      });
    }
    function updateComets(time) {
      effectGroup.children.forEach((child) => {
        if (!child.userData.travel) return;
        const travel = child.userData.travel;
        const phase = currentT >= travel.t0 && currentT <= travel.t1
          ? Math.min(1, Math.max(0, (currentT - travel.t0) / Math.max(0.001, travel.t1 - travel.t0)))
          : ((time / 1200) % 1);
        child.position.copy(arcPointFor(travel, phase, 1.04));
        child.scale.setScalar(1 + 0.25 * Math.sin(time / 130));
      });
      effectGroup.children.forEach((child) => {
        if (child.geometry?.type === 'TorusGeometry') child.scale.setScalar(1 + 0.12 * Math.sin(time / 300));
      });
    }
    function updateText(force = false) {
      const event = currentEventFor(runtime, currentT);
      const feedKey = `${Math.floor(currentT * 4)}:${event?.index}:${viewerId}`;
      yearLabel.textContent = formatJourneyTime(currentT);
      dateLabel.textContent = event?.dateLabel || '';
      if (event) {
        banner.innerHTML = `<strong>${escapeHtml(event.dateLabel || event.year)}</strong><span>${escapeHtml(event.label)}</span><small>${escapeHtml([event.routeLabel, event.place || event.placeRec?.name, event.approx ? 'approximate date' : '', event.confidence].filter(Boolean).join(' - '))}</small>`;
      }
      if (force || feedKey !== lastFeedKey) {
        lastFeedKey = feedKey;
        feed.innerHTML = runtime.events.map((item) => `<button class="journey-feed-item ${item.index === event?.index ? 'active' : ''} ${item.t <= currentT ? 'past' : ''}" data-feed-event="${item.index}" type="button"><b style="color:${item.color}">${escapeHtml(item.glyph)}</b><strong>${escapeHtml(item.dateLabel || item.year)}</strong><span>${escapeHtml(item.label)}</span><small>${escapeHtml([item.routeLabel, item.place || item.placeRec?.name, item.confidence].filter(Boolean).join(' - '))}</small></button>`).join('');
        feed.querySelectorAll('[data-feed-event]').forEach((button) => button.addEventListener('click', () => {
          const selected = runtime.events[Number(button.dataset.feedEvent)];
          currentT = selected.t;
          slider.value = String(Math.round(currentT * 100));
          updateFrame(performance.now(), true);
        }));
        feed.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
      }
      const castKey = `${Math.floor(currentT * 2)}:${viewerId}`;
      if (force || castKey !== lastCastKey) {
        lastCastKey = castKey;
        const visible = [...runtime.models.values()].filter((model) => model.visible && currentT >= model.appearT && currentT <= model.endT && runtime.personAt(model, currentT).vec).sort((a, b) => a.person.displayName.localeCompare(b.person.displayName)).slice(0, 80);
        cast.innerHTML = visible.map((model) => {
          const position = runtime.personAt(model, currentT);
          const relation = relationshipLabel(runtime, viewerId, model.id);
          return `<div class="journey-cast-row"><i style="background:${model.color}"></i><div><strong>${escapeHtml(model.person.displayName)}</strong><span>${escapeHtml([relation, position.moving ? 'travelling' : position.placeRec?.name].filter(Boolean).join(' - '))}</span></div></div>`;
        }).join('') || '<p>No people are visible at this time.</p>';
      }
    }
    function updateFrame(time, force = false) {
      const event = currentEventFor(runtime, currentT);
      slider.value = String(Math.round(currentT * 100));
      updateRoutes();
      updatePeople();
      updateEventPoints();
      rebuildEffects(event, currentT);
      updateComets(time);
      updateText(force);
      if (follow && event?.placeRec) {
        const target = -(event.placeRec.lon * DEG);
        globeGroup.rotation.y += (target - globeGroup.rotation.y) * 0.055;
      } else {
        globeGroup.rotation.y += 0.0012;
      }
      globeGroup.rotation.x = Math.sin(time / 9000) * 0.045;
      stars.rotation.y += 0.0001;
      renderer.render(scene, camera);
    }
    function animate(time) {
      if (playing) {
        currentT += speed / 60;
        if (currentT > runtime.end) currentT = runtime.start;
      }
      updateFrame(time);
      journeyFrame = requestAnimationFrame(animate);
    }
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resizeRenderer) : null;
    observer?.observe(host);
    window.addEventListener('resize', resizeRenderer);
    resizeRenderer();
    updateFrame(performance.now(), true);
    animate(performance.now());
    journeyCleanup = () => {
      observer?.disconnect();
      window.removeEventListener('resize', resizeRenderer);
      disposeObject3D(scene);
      renderer.dispose();
      renderer.domElement.remove();
    };
  }

  function renderWorkers() {
    app.innerHTML = `<section class="panel"><p class="eyebrow">Family research queue</p><h2>Background workers gather evidence for the tree</h2><p class="lede">Workers plan searches, summarize records, prepare review briefs, and identify which names, dates, places, relationships, residences, migrations, and sources would make the tree and Journey more complete. They stop at access, payment, privacy, and proof boundaries.</p><div class="grid">${tree.workers.map((worker) => `<article class="card"><span class="worker-state ${escapeHtml(worker.state)}">${escapeHtml(worker.state)}</span><h3>${escapeHtml(worker.title)}</h3><p><strong>Tree upgrade:</strong> ${escapeHtml(worker.claim)}</p><p><strong>Stop condition:</strong> ${escapeHtml(worker.stop)}</p><p><strong>Privacy:</strong> ${escapeHtml(worker.privacy)}</p></article>`).join('')}</div></section>`;
  }
  function renderReview() {
    const claims = tree.claims || [];
    const queue = tree.reviewQueue || [];
    const gaps = claims.map((claim) => ({ claim, gap: proofGapForClaim(claim) })).filter((item) => item.gap);
    const decisions = queue.filter((item) => reviewDecisions[item.id]).length;
    app.innerHTML = `<section class="review-page">
      <div class="panel review-hero">
        <div><p class="eyebrow">Evidence review</p><h2>A search hit is not a fact.</h2><p class="lede compact-lede">Claims, citations, proof gaps, contradictions, and negative searches stay visible until a person decides what belongs in the canonical tree. Decisions below are stored only in this browser and never rewrite sample facts.</p></div>
        <div class="review-metrics"><div><strong>${queue.length}</strong><span>review items</span></div><div><strong>${gaps.length}</strong><span>proof gaps</span></div><div><strong>${decisions}</strong><span>local decisions</span></div></div>
      </div>
      <div class="review-layout">
        <section class="panel"><div class="section-header"><div><p class="eyebrow">Human review queue</p><h3>Proposed and disputed upgrades</h3></div></div><div class="review-list">${queue.map((item) => {
          const claim = claimById(item.claimId);
          const local = reviewDecisions[item.id];
          const state = local?.state || item.state;
          const citations = (claim?.citationIds || []).map(citationById).filter(Boolean);
          return `<article class="review-card" data-review-id="${escapeHtml(item.id)}"><div class="review-card-head"><span class="worker-state ${escapeHtml(state)}">${escapeHtml(state)}</span><span class="badge">${escapeHtml(item.priority)} priority</span></div><h3>${escapeHtml(claim?.label || item.question)}</h3><p>${escapeHtml(item.question)}</p><dl class="review-contract"><dt>GEDCOM upgrade</dt><dd>${escapeHtml(claim?.gedcomField)}</dd><dt>Journey payoff</dt><dd>${escapeHtml(claim?.journeyGap)}</dd><dt>Accept when</dt><dd>${escapeHtml(item.acceptanceRule)}</dd><dt>Reject when</dt><dd>${escapeHtml(item.falsificationRule)}</dd><dt>Next action</dt><dd>${escapeHtml(item.nextAction)}</dd><dt>Stop</dt><dd>${escapeHtml(item.stopCondition)}</dd></dl><details><summary>${citations.length} citation${citations.length === 1 ? '' : 's'} and reasoning</summary><p>${escapeHtml(claim?.reasoning)}</p>${citations.map((citation) => { const source = sourceById(citation.sourceId); return `<div class="citation"><strong>${escapeHtml(source?.title || citation.sourceId)}</strong><span>${escapeHtml(citation.locator)} · ${escapeHtml(source?.sourceClass)} / ${escapeHtml(source?.informationClass)} / ${escapeHtml(source?.evidenceType)}</span><q>${escapeHtml(citation.excerpt)}</q></div>`; }).join('')}</details><div class="review-actions" role="group" aria-label="Review decision"><button type="button" data-decision="accepted">Accept candidate</button><button type="button" data-decision="rejected">Reject</button><button type="button" data-decision="deferred">Defer</button></div>${local ? `<p class="local-decision">Local decision recorded ${escapeHtml(new Date(local.decidedAt).toLocaleString())}; canonical sample data is unchanged.</p>` : ''}</article>`;
        }).join('')}</div></section>
        <aside class="review-side"><section class="panel"><p class="eyebrow">Proof gaps</p><h3>What still needs evidence</h3><div class="gap-list">${gaps.map(({ claim, gap }) => `<article><span class="badge warn">${escapeHtml(gap.level)}</span><strong>${escapeHtml(claim.label)}</strong><p>${escapeHtml(gap.message)}</p></article>`).join('')}</div></section><section class="panel"><p class="eyebrow">Negative searches</p><h3>Absence is part of the record</h3>${(tree.negativeSearches || []).map((item) => `<article class="negative-search"><strong>${escapeHtml(item.query)}</strong><p>${escapeHtml(item.result)}. ${escapeHtml(item.implication)}</p><span>${escapeHtml(item.source)} · ${escapeHtml(item.coverage)} · ${escapeHtml(item.searchedAt)}</span></article>`).join('')}</section></aside>
      </div>
    </section>`;
    app.querySelectorAll('[data-review-id] [data-decision]').forEach((button) => button.addEventListener('click', () => {
      saveReviewDecision(button.closest('[data-review-id]').dataset.reviewId, button.dataset.decision);
      renderReview();
    }));
  }
  function renderSources() {
    app.innerHTML = `<section class="panel"><p class="eyebrow">Source packs</p><h2>Find the records that strengthen the tree</h2><p class="lede">A source pack describes which country-specific records can prove names, dates, places, relationships, residences, migrations, and confidence. Open-source contributors can add packs for their own countries.</p><div class="grid">${tree.sourcePacks.map((pack) => `<article class="card source-pack"><h3>${escapeHtml(pack.country)}</h3><p>${escapeHtml(pack.records.join(', '))}</p><span class="badge">${escapeHtml(pack.lane)}</span></article>`).join('')}</div><h3>Family questions</h3><ul class="question-list">${tree.questions.map((question) => `<li>${escapeHtml(question)}</li>`).join('')}</ul></section>`;
  }
  function gedcomDateValue(value) {
    if (!value) return '';
    return eventYearLabel(value).toUpperCase();
  }
  function buildGedcom() {
    const individualIds = new Map(tree.people.map((item, index) => [item.id, `@I${index + 1}@`]));
    const personFamiliesAsChild = new Map();
    const personFamiliesAsSpouse = new Map();
    const families = [];
    const familyBySpouseKey = new Map();
    function familyId(index) { return `@F${index + 1}@`; }
    function addFamily(spouseIds, children, marriage) {
      const normalizedSpouses = [...new Set(spouseIds.filter(Boolean))];
      const normalizedChildren = [...new Set(children.filter(Boolean))];
      const key = normalizedSpouses.slice().sort().join('|') || `children-${normalizedChildren.join('|')}`;
      let family = familyBySpouseKey.get(key);
      if (!family) {
        family = { id: familyId(families.length), spouseIds: normalizedSpouses, children: [], marriage: marriage || null };
        families.push(family);
        familyBySpouseKey.set(key, family);
      }
      normalizedChildren.forEach((childId) => { if (!family.children.includes(childId)) family.children.push(childId); });
      if (!family.marriage && marriage) family.marriage = marriage;
      return family;
    }
    function addGedcomFact(tag, fact) {
      if (!fact) return;
      text += `1 ${tag}\n`;
      if (fact.date) text += `2 DATE ${gedcomDateValue(fact.date)}\n`;
      if (fact.place) text += `2 PLAC ${fact.place}\n`;
      if (fact.confidence) text += `2 NOTE Confidence: ${fact.confidence}\n`;
    }
    tree.people.forEach((item) => {
      if (item.marriage?.spouseId) addFamily([item.id, item.marriage.spouseId], [], item.marriage);
    });
    tree.people.forEach((item) => {
      const parents = parentsOf(item);
      if (parents.length) addFamily(parents, [item.id], null);
    });
    families.forEach((family) => {
      family.spouseIds.forEach((spouseId) => {
        if (!personFamiliesAsSpouse.has(spouseId)) personFamiliesAsSpouse.set(spouseId, []);
        personFamiliesAsSpouse.get(spouseId).push(family.id);
      });
      family.children.forEach((childId) => personFamiliesAsChild.set(childId, family.id));
    });
    let text = '0 HEAD\n1 GEDC\n2 VERS 7.0\n1 SOUR Roots\n1 CHAR UTF-8\n';
    tree.people.forEach((item) => {
      const given = [item.name.first, item.name.middle].filter(Boolean).join(' ');
      text += `0 ${individualIds.get(item.id)} INDI\n1 NAME ${given || ''} /${item.name.last || ''}/\n`;
      if (item.name.maiden && item.name.maiden !== item.name.last) text += `1 NAME ${given || ''} /${item.name.maiden}/\n2 TYPE birth\n`;
      (item.name.marriedNames || []).forEach((surname) => { text += `1 NAME ${given || ''} /${surname}/\n2 TYPE married\n`; });
      if (item.gender) text += `1 SEX ${item.gender === 'female' ? 'F' : item.gender === 'male' ? 'M' : 'U'}\n`;
      (personFamiliesAsSpouse.get(item.id) || []).forEach((famId) => { text += `1 FAMS ${famId}\n`; });
      if (personFamiliesAsChild.has(item.id)) text += `1 FAMC ${personFamiliesAsChild.get(item.id)}\n`;
      addGedcomFact('BIRT', item.birth);
      addGedcomFact('DEAT', item.death);
      (item.residences || []).forEach((residence) => addGedcomFact('RESI', residence));
      if (item.migration) {
        text += '1 IMMI\n';
        if (item.migration.date) text += `2 DATE ${gedcomDateValue(item.migration.date)}\n`;
        if (item.migration.to || item.migration.place) text += `2 PLAC ${item.migration.to || item.migration.place}\n`;
        if (item.migration.from) text += `2 NOTE From: ${item.migration.from}\n`;
        if (item.migration.confidence) text += `2 NOTE Confidence: ${item.migration.confidence}\n`;
      }
      if (item.notes) text += `1 NOTE ${item.notes.replace(/\n+/g, ' ')}\n`;
    });
    families.forEach((family) => {
      text += `0 ${family.id} FAM\n`;
      family.spouseIds.forEach((spouseId) => {
        const item = person(spouseId);
        const tag = item?.gender === 'female' ? 'WIFE' : 'HUSB';
        text += `1 ${tag} ${individualIds.get(spouseId)}\n`;
      });
      family.children.forEach((childId) => { text += `1 CHIL ${individualIds.get(childId)}\n`; });
      if (family.marriage) {
        text += '1 MARR\n';
        if (family.marriage.date) text += `2 DATE ${gedcomDateValue(family.marriage.date)}\n`;
        if (family.marriage.place) text += `2 PLAC ${family.marriage.place}\n`;
        if (family.marriage.confidence) text += `2 NOTE Confidence: ${family.marriage.confidence}\n`;
        if (family.marriage.divorce) addGedcomFact('DIV', family.marriage.divorce);
      }
    });
    return `${text}0 TRLR\n`;
  }

  function download(name, text, type) {
    const blob = new Blob([text], { type });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
  }
  function renderExport() {
    const importedActive = tree.project?.source === 'gedcom';
    app.innerHTML = `<section class="panel"><p class="eyebrow">Export</p><h2>Keep the family tree portable</h2><p class="lede">Roots should help you move your tree between local backups, Ancestry, RootsMagic, FamilySearch-style workflows, Gramps, Family Tree Maker, and other genealogy tools. Journey is the signature replay; GEDCOM is the durable interchange format.</p><p class="save-state">${escapeHtml(localTreeStatus())}</p><div class="downloads"><button id="gedcom">Download local GEDCOM</button><button id="gedcomx">Download GEDCOM X-style JSON</button>${!importedActive && hasImportedTree() ? '<button id="useImportedExportTree" class="ghost" type="button">Use imported tree</button>' : ''}<button id="resetExportTree" class="ghost" type="button">${importedActive ? 'Use sample' : 'Reset sample'}</button></div><p class="badge warn">Review living-person and private-source details before exporting or sharing a real tree.</p></section>`;
    document.getElementById('gedcom').addEventListener('click', () => download('roots-local-tree.ged', buildGedcom(), 'text/plain'));
    document.getElementById('gedcomx').addEventListener('click', () => download('roots-local-tree.gedcomx.json', JSON.stringify({ metadata: tree.project, persons: tree.people, relationships: tree.relationships }, null, 2), 'application/json'));
    document.getElementById('useImportedExportTree')?.addEventListener('click', () => {
      if (!activateImportedTree()) return;
      renderExport();
    });
    document.getElementById('resetExportTree').addEventListener('click', () => {
      const message = importedActive
        ? 'Switch to the fictional sample tree? Your imported tree will stay saved in this browser.'
        : 'Reset the browser-local Roots tree back to the fictional sample data?';
      if (!confirm(message)) return;
      resetLocalTree();
      renderExport();
    });
  }

  setView(validViews.has(location.hash.slice(1)) ? location.hash.slice(1) : 'start', { syncUrl: false });
})();
