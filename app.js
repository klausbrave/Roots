import * as THREE from './node_modules/three/build/three.module.js';

(function () {
  const tree = window.ROOTS_SAMPLE_TREE;
  const app = document.getElementById('app');
  const navButtons = Array.from(document.querySelectorAll('nav button'));
  const monthNames = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const peopleById = new Map(tree.people.map((item) => [item.id, item]));
  const relationshipParents = new Map();
  let selectedPersonId = tree.project?.homePerson || 'mara';
  let rootPersonId = selectedPersonId;
  let activeTreeMode = 'pedigree';
  let profileOpen = true;
  let fanGenerations = 4;
  let listState = { query: '', filterKey: 'all', filterValue: '', sortKey: 'name', sortDir: 'asc' };
  let journeyFrame = null;
  let journeyCleanup = null;

  tree.relationships
    .filter((rel) => rel.type === 'parent-child')
    .forEach((rel) => {
      if (!relationshipParents.has(rel.childId)) relationshipParents.set(rel.childId, []);
      relationshipParents.get(rel.childId).push(rel.parentId);
    });

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));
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
    const explicit = Array.isArray(item.parents) ? item.parents : null;
    return explicit || relationshipParents.get(item.id) || [];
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
    const year = Number(String(value || '').slice(0, 4));
    return Number.isFinite(year) ? year : null;
  }
  function dateSortValue(value) {
    if (!value) return Number.POSITIVE_INFINITY;
    const text = String(value);
    const parts = text.split('-').map(Number);
    if (parts.length === 1) return parts[0] * 10000;
    if (parts.length === 2) return parts[0] * 10000 + parts[1] * 100;
    return parts[0] * 10000 + parts[1] * 100 + parts[2];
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

  function setView(view) {
    setDynamicCleanups();
    navButtons.forEach((button) => button.classList.toggle('active', button.dataset.view === view));
    app.dataset.view = view;
    if (view === 'start') renderStart();
    if (view === 'tree') renderTree();
    if (view === 'journey') renderJourney();
    if (view === 'workers') renderWorkers();
    if (view === 'sources') renderSources();
    if (view === 'export') renderExport();
  }
  navButtons.forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)));

  function renderStart() {
    const prompt = 'You are helping me build my private Roots genealogy project. Read PROJECT.md and AGENTS.md first. Do not change canonical facts directly. Help me replace the sample people with my parents and grandparents, generate family interview questions, and create my first proof-gap list.';
    app.innerHTML = `
      <section class="hero">
        <div class="panel hero-copy">
          <p class="eyebrow">Build from evidence, not guesses</p>
          <h2>Your private family-history workspace, guided by Codex.</h2>
          <p class="lede">Roots helps you start with family knowledge, organize source-backed research, and watch a family story unfold across time and place. The public starter uses fictional data; real family projects should stay private by default.</p>
          <div class="metrics-grid">
            <div class="stat"><strong>${tree.people.length}</strong><span>sample people</span></div>
            <div class="stat"><strong>${tree.sourcePacks.length}</strong><span>source packs</span></div>
            <div class="stat"><strong>${tree.workers.length}</strong><span>starter workers</span></div>
          </div>
        </div>
        <div class="panel prompt-panel">
          <p class="eyebrow">First Codex prompt</p>
          <pre class="prompt" id="promptText">${escapeHtml(prompt)}</pre>
          <button id="copyPrompt" class="primary">Copy prompt</button>
        </div>
      </section>`;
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
      <section class="tree-page">
        <div class="panel tree-workspace">
          <div class="section-header">
            <div>
              <p class="eyebrow">TreeView</p>
              <h2>Pedigree, fan, and list views</h2>
              <p class="lede compact-lede">Use explicit genealogy fields, GEDCOM-style dates, and sortable views so a person can compare records without reading free text.</p>
            </div>
            <button id="profileToggle" class="ghost" type="button" aria-expanded="${profileOpen}">${profileOpen ? 'Hide profile' : 'Show profile'}</button>
          </div>
          <div class="toolbar mode-tabs" role="tablist" aria-label="Tree views">
            ${['pedigree', 'fan', 'list'].map((mode) => `<button type="button" data-mode="${mode}" class="${activeTreeMode === mode ? 'active' : ''}">${mode[0].toUpperCase() + mode.slice(1)}</button>`).join('')}
          </div>
          <div id="treeCanvas" class="tree-stage" data-mode="${activeTreeMode}"></div>
        </div>
        <aside class="panel profile ${profileOpen ? '' : 'is-hidden'}" id="profile"></aside>
      </section>`;
    app.querySelectorAll('[data-mode]').forEach((button) => button.addEventListener('click', () => setTreeMode(button.dataset.mode)));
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
    return ['Focus', 'Parents', 'Grandparents', 'Great-grandparents', '2x great-grandparents', '3x great-grandparents', '4x great-grandparents'][index] || `${index} generations back`;
  }
  function roleLabel(role) {
    return role === 'mother' ? 'Mother' : role === 'father' ? 'Father' : 'Ancestor';
  }
  function pedigreeCard(node) {
    if (node.type === 'gap') {
      const child = person(node.childId);
      return `<article class="pedigree-card research-gap" data-gap="${escapeHtml(node.key)}">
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
    const cardW = 178;
    const cardH = 64;
    const colGap = 54;
    const rowH = 78;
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
        wires.push(`<path class="wire ${parent.type === 'gap' ? 'wire-gap' : ''}" d="M ${x1} ${y1} C ${x1 + 28} ${y1}, ${x2 - 28} ${y2}, ${x2} ${y2}" />`);
      });
    });
    const labels = Array.from({ length: maxGenerations }, (_, index) => `<div class="generation-label" style="left:${left + index * (cardW + colGap)}px; width:${cardW}px">${escapeHtml(generationLabel(index))}</div>`).join('');
    const cards = nodes.map((node) => {
      const p = pos(node);
      return `<div class="pedigree-slot" style="left:${p.x}px; top:${p.y}px; width:${cardW}px">${pedigreeCard(node)}</div>`;
    }).join('');
    stage.innerHTML = `<div class="pedigree-scroll" tabindex="0" aria-label="Pedigree chart"><div class="pedigree-chart" style="width:${width}px; height:${height}px">${labels}<svg class="pedigree-wires" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">${wires.join('')}</svg>${cards}</div></div>`;
    bindPersonCards();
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
  function renderProfile() {
    const aside = document.getElementById('profile');
    if (!aside) return;
    const item = person(selectedPersonId);
    const marriage = item?.marriage;
    const migration = item?.migration;
    aside.innerHTML = `
      <div class="profile-head">
        <p class="eyebrow">Profile card</p>
        <button class="ghost small" id="closeProfile" type="button">Hide</button>
      </div>
      <h3>${escapeHtml(fullName(item))}</h3>
      <dl>
        <dt>Birth date</dt><dd>${escapeHtml(formatDate(item.birth?.date))}</dd>
        <dt>Birth place</dt><dd>${escapeHtml(item.birth?.place || 'Unknown')}</dd>
        <dt>Death date</dt><dd>${escapeHtml(formatDate(item.death?.date))}</dd>
        <dt>Death place</dt><dd>${escapeHtml(item.death?.place || 'Unknown')}</dd>
        <dt>Maiden name</dt><dd>${escapeHtml(item.name.maiden || 'Not applicable / unknown')}</dd>
        <dt>Married names</dt><dd>${escapeHtml((item.name.marriedNames || []).join(', ') || 'None recorded')}</dd>
        <dt>Marriage date</dt><dd>${escapeHtml(formatDate(marriage?.date))}</dd>
        <dt>Marriage place</dt><dd>${escapeHtml(marriage?.place || 'None recorded')}</dd>
        <dt>Migration</dt><dd>${escapeHtml(migration ? `${migration.from} to ${migration.to}, ${formatDate(migration.date)}` : 'None recorded')}</dd>
        <dt>Notes</dt><dd>${escapeHtml(item.notes || 'No notes')}</dd>
      </dl>
      <button id="focusPerson" class="secondary" type="button">Focus tree here</button>`;
    document.getElementById('closeProfile').addEventListener('click', () => {
      profileOpen = false;
      renderTree();
    });
    document.getElementById('focusPerson').addEventListener('click', () => setTreeRoot(item.id));
  }

  function journeyEvents() {
    const out = [];
    tree.people.forEach((item) => {
      if (item.birth) out.push({ year: yearOf(item.birth.date), date: item.birth.date, type: 'birth', person: item, place: item.birth.place, lat: item.birth.lat, lon: item.birth.lon, label: `${fullName(item)} is born` });
      if (item.marriage) out.push({ year: yearOf(item.marriage.date), date: item.marriage.date, type: 'marriage', person: item, place: item.marriage.place, lat: item.marriage.lat, lon: item.marriage.lon, label: `${fullName(item)} marries` });
      (item.residences || []).forEach((residence) => out.push({ year: yearOf(residence.date), date: residence.date, type: 'residence', person: item, place: residence.place, lat: residence.lat, lon: residence.lon, label: `${fullName(item)} lives in ${cityOf(residence.place)}` }));
      if (item.migration) out.push({ year: yearOf(item.migration.date), date: item.migration.date, type: 'migration', person: item, place: item.migration.to, lat: item.migration.toLat, lon: item.migration.toLon, fromLat: item.migration.fromLat, fromLon: item.migration.fromLon, from: item.migration.from, label: `${fullName(item)} migrates to ${cityOf(item.migration.to)}` });
      if (item.death) out.push({ year: yearOf(item.death.date), date: item.death.date, type: 'death', person: item, place: item.death.place, lat: item.death.lat, lon: item.death.lon, label: `${fullName(item)} dies` });
    });
    return out.filter((event) => Number.isFinite(event.year)).sort((a, b) => a.year - b.year || String(a.label).localeCompare(b.label));
  }

  const journeyColors = { birth: '#79d6ff', marriage: '#ffbf78', migration: '#6ee7d8', residence: '#ffe08a', death: '#b9c1d9' };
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

  function disposeObject3D(object) {
    object.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.filter(Boolean).forEach((material) => material.dispose());
    });
  }
  function latLonVector(lat, lon, radius = 1) {
    const latRad = lat * Math.PI / 180;
    const lonRad = lon * Math.PI / 180;
    return new THREE.Vector3(
      radius * Math.cos(latRad) * Math.sin(lonRad),
      radius * Math.sin(latRad),
      radius * Math.cos(latRad) * Math.cos(lonRad)
    );
  }
  function orientToSurface(object, vector) {
    object.position.copy(vector);
    object.lookAt(vector.clone().multiplyScalar(2));
  }
  function createGraticule() {
    const group = new THREE.Group();
    const material = new THREE.LineBasicMaterial({ color: 0xb8d7f0, transparent: true, opacity: 0.22 });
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
      const step = Math.max(2.5, Math.min(6, (maxLon - minLon) / 16));
      for (let lon = minLon; lon <= maxLon; lon += step) {
        for (let lat = minLat; lat <= maxLat; lat += step) {
          if (pointInPolygon(lon, lat, polygon)) points.push(latLonVector(lat, lon, 1.012));
        }
      }
      for (let i = 0; i < polygon.length; i++) {
        const a = polygon[i];
        const b = polygon[(i + 1) % polygon.length];
        for (let t = 0; t <= 1; t += 0.08) {
          points.push(latLonVector(a[1] + (b[1] - a[1]) * t, a[0] + (b[0] - a[0]) * t, 1.014));
        }
      }
    });
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.PointsMaterial({ color: 0xa2d39b, size: 0.018, transparent: true, opacity: 0.82, depthWrite: false });
    return new THREE.Points(geometry, material);
  }
  function createStars() {
    const points = [];
    for (let i = 0; i < 420; i++) {
      const theta = ((Math.sin(i * 12.9898) * 43758.5453) % 1) * Math.PI * 2;
      const phi = Math.acos(2 * (((Math.sin(i * 78.233) * 19341.113) % 1 + 1) % 1) - 1);
      const radius = 8 + (i % 17) * 0.13;
      points.push(new THREE.Vector3(
        radius * Math.sin(phi) * Math.cos(theta),
        radius * Math.sin(phi) * Math.sin(theta),
        radius * Math.cos(phi)
      ));
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.PointsMaterial({ color: 0xd8ecff, size: 0.018, transparent: true, opacity: 0.8, depthWrite: false });
    return new THREE.Points(geometry, material);
  }
  function createArc(start, end, color, active) {
    const startVector = latLonVector(start.lat, start.lon, 1.035);
    const endVector = latLonVector(end.lat, end.lon, 1.035);
    const points = [];
    for (let i = 0; i <= 64; i++) {
      const t = i / 64;
      const mixed = startVector.clone().lerp(endVector, t).normalize();
      const height = (active ? 0.34 : 0.22) * Math.sin(Math.PI * t);
      points.push(mixed.multiplyScalar(1.035 + height));
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity: active ? 0.95 : 0.5 });
    return new THREE.Line(geometry, material);
  }
  function renderJourney() {
    const allEvents = journeyEvents();
    const minYear = allEvents[0]?.year || 1900;
    const maxYear = allEvents[allEvents.length - 1]?.year || 2026;
    let currentYear = maxYear;
    let playing = false;
    let lastAdvance = 0;
    let lastBuiltKey = '';
    const activeMarkers = [];
    app.innerHTML = `
      <section class="journey-page">
        <div class="journey-stage panel">
          <div class="section-header journey-header">
            <div>
              <p class="eyebrow">Journey</p>
              <h2>Family movement through time</h2>
            </div>
            <div class="journey-now"><span id="yearLabel">${maxYear}</span></div>
          </div>
          <div class="globe-frame">
            <div id="globe" aria-label="Three.js globe showing family events over time"></div>
            <div class="journey-banner" id="journeyBanner"></div>
          </div>
          <div class="journey-controls">
            <button id="playJourney" class="primary" type="button">Play</button>
            <input class="timeline" id="yearSlider" type="range" min="${minYear}" max="${maxYear}" value="${maxYear}" aria-label="Timeline year">
          </div>
          <div class="journey-legend" aria-label="Event types">${Object.entries(journeyColors).map(([type, color]) => `<span><i style="background:${color}"></i>${type}</span>`).join('')}</div>
        </div>
        <aside class="panel event-panel">
          <p class="eyebrow">Event feed</p>
          <div class="event-feed" id="eventFeed">${allEvents.map((event, index) => `<button class="event-item" data-event-index="${index}" type="button"><strong>${event.year}</strong><span>${escapeHtml(event.label)}</span><small>${escapeHtml(formatDate(event.date))} - ${escapeHtml(event.place || 'Unknown place')}</small></button>`).join('')}</div>
        </aside>
      </section>`;

    const host = document.getElementById('globe');
    const slider = document.getElementById('yearSlider');
    const play = document.getElementById('playJourney');
    const yearLabel = document.getElementById('yearLabel');
    const banner = document.getElementById('journeyBanner');
    const feedButtons = Array.from(document.querySelectorAll('[data-event-index]'));
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x08121b, 0.055);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0.08, 3.55);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x08121b, 1);
    host.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0x87aebf, 1.2);
    const key = new THREE.DirectionalLight(0xffffff, 2.6);
    key.position.set(-2.2, 1.9, 3.4);
    const rim = new THREE.DirectionalLight(0x68a6ff, 1.35);
    rim.position.set(2.5, -0.8, -2);
    scene.add(ambient, key, rim);

    const stars = createStars();
    scene.add(stars);
    const globeGroup = new THREE.Group();
    scene.add(globeGroup);
    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(1, 96, 96),
      new THREE.MeshStandardMaterial({ color: 0x175873, roughness: 0.92, metalness: 0.02, emissive: 0x06121b, emissiveIntensity: 0.5 })
    );
    globeGroup.add(earth);
    globeGroup.add(createGraticule());
    globeGroup.add(createLandDots());
    const atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.075, 64, 64),
      new THREE.MeshBasicMaterial({ color: 0x5ba9ff, transparent: true, opacity: 0.17, side: THREE.BackSide, blending: THREE.AdditiveBlending })
    );
    globeGroup.add(atmosphere);
    const arcGroup = new THREE.Group();
    const markerGroup = new THREE.Group();
    globeGroup.add(arcGroup, markerGroup);

    slider.addEventListener('input', () => {
      currentYear = Number(slider.value);
      rebuildSceneForYear();
    });
    play.addEventListener('click', () => {
      playing = !playing;
      play.textContent = playing ? 'Pause' : 'Play';
    });
    feedButtons.forEach((button) => button.addEventListener('click', () => {
      const event = allEvents[Number(button.dataset.eventIndex)];
      currentYear = event.year;
      slider.value = String(currentYear);
      rebuildSceneForYear(true);
    }));

    function resizeRenderer() {
      const rect = host.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    }
    function currentEvent() {
      const visible = allEvents.filter((event) => event.year <= currentYear);
      return visible[visible.length - 1] || allEvents[0];
    }
    function clearGroup(group) {
      while (group.children.length) {
        const child = group.children.pop();
        disposeObject3D(child);
      }
    }
    function rebuildSceneForYear(force = false) {
      const now = currentEvent();
      const key = `${currentYear}:${now?.label}`;
      if (!force && key === lastBuiltKey) return now;
      lastBuiltKey = key;
      activeMarkers.length = 0;
      clearGroup(arcGroup);
      clearGroup(markerGroup);
      allEvents.filter((event) => event.year <= currentYear && event.type === 'migration').forEach((event) => {
        arcGroup.add(createArc({ lat: event.fromLat, lon: event.fromLon }, { lat: event.lat, lon: event.lon }, journeyColors.migration, event.year === now.year && event.label === now.label));
      });
      allEvents.filter((event) => event.year <= currentYear).forEach((event) => {
        const active = event.year === now.year && event.label === now.label;
        const color = new THREE.Color(journeyColors[event.type] || '#ffffff');
        const marker = new THREE.Mesh(
          new THREE.SphereGeometry(active ? 0.035 : 0.024, 18, 18),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: active ? 1 : 0.86 })
        );
        marker.userData = { active, baseScale: 1 };
        marker.position.copy(latLonVector(event.lat, event.lon, 1.046));
        markerGroup.add(marker);
        if (active) {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.062, 0.004, 8, 48),
            new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending })
          );
          orientToSurface(ring, latLonVector(event.lat, event.lon, 1.051));
          ring.userData = { activeRing: true };
          markerGroup.add(ring);
          activeMarkers.push(marker, ring);
        }
      });
      updateText(now);
      return now;
    }
    function updateText(now) {
      if (!now) return;
      yearLabel.textContent = String(currentYear);
      banner.innerHTML = `<strong>${escapeHtml(formatDate(now.date))}</strong><span>${escapeHtml(now.label)}</span><small>${escapeHtml(now.place || 'Unknown place')}</small>`;
      feedButtons.forEach((button) => {
        const event = allEvents[Number(button.dataset.eventIndex)];
        const active = event.year === now.year && event.label === now.label;
        button.classList.toggle('active', active);
        button.classList.toggle('past', event.year <= currentYear);
      });
    }
    function animate(time) {
      if (playing && (!lastAdvance || time - lastAdvance > 720)) {
        currentYear = currentYear >= maxYear ? minYear : currentYear + 1;
        slider.value = String(currentYear);
        lastAdvance = time;
        rebuildSceneForYear();
      }
      const now = rebuildSceneForYear();
      const targetLon = now?.lon ?? 174.7;
      const targetRotation = -(targetLon * Math.PI / 180) + Math.sin(time / 6000) * 0.07;
      globeGroup.rotation.y += (targetRotation - globeGroup.rotation.y) * 0.045;
      globeGroup.rotation.x = Math.sin(time / 9000) * 0.055;
      stars.rotation.y += 0.00012;
      activeMarkers.forEach((marker) => {
        const pulse = 1 + 0.16 * Math.sin(time / 260);
        marker.scale.setScalar(pulse);
        if (marker.userData.activeRing) marker.material.opacity = 0.55 + 0.28 * Math.sin(time / 420);
      });
      renderer.render(scene, camera);
      journeyFrame = requestAnimationFrame(animate);
    }

    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resizeRenderer) : null;
    observer?.observe(host);
    window.addEventListener('resize', resizeRenderer);
    resizeRenderer();
    rebuildSceneForYear(true);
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
    app.innerHTML = `<section class="panel"><p class="eyebrow">Operations</p><h2>Background Codex workers with boundaries</h2><p class="lede">Workers can plan, search, summarize, and prepare review briefs. They stop at access, payment, privacy, and proof boundaries.</p><div class="grid">${tree.workers.map((worker) => `<article class="card"><span class="worker-state ${escapeHtml(worker.state)}">${escapeHtml(worker.state)}</span><h3>${escapeHtml(worker.title)}</h3><p><strong>Claim:</strong> ${escapeHtml(worker.claim)}</p><p><strong>Stop condition:</strong> ${escapeHtml(worker.stop)}</p><p><strong>Privacy:</strong> ${escapeHtml(worker.privacy)}</p></article>`).join('')}</div></section>`;
  }
  function renderSources() {
    app.innerHTML = `<section class="panel"><p class="eyebrow">Source packs</p><h2>Teach Roots where to look in each country</h2><p class="lede">A source pack describes record types, access lanes, and stop rules. Open-source contributors can add packs for their own countries.</p><div class="grid">${tree.sourcePacks.map((pack) => `<article class="card source-pack"><h3>${escapeHtml(pack.country)}</h3><p>${escapeHtml(pack.records.join(', '))}</p><span class="badge">${escapeHtml(pack.lane)}</span></article>`).join('')}</div><h3>Family questions</h3><ul class="question-list">${tree.questions.map((question) => `<li>${escapeHtml(question)}</li>`).join('')}</ul></section>`;
  }
  function buildGedcom() {
    let text = '0 HEAD\n1 GEDC\n2 VERS 7.0\n1 SOUR Roots\n1 CHAR UTF-8\n';
    tree.people.forEach((item, index) => {
      text += `0 @I${index + 1}@ INDI\n1 NAME ${item.name.first} /${item.name.last}/\n`;
      if (item.birth) text += `1 BIRT\n2 DATE ${formatDate(item.birth.date)}\n2 PLAC ${item.birth.place}\n`;
      if (item.death) text += `1 DEAT\n2 DATE ${formatDate(item.death.date)}\n2 PLAC ${item.death.place}\n`;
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
    app.innerHTML = `<section class="panel"><p class="eyebrow">Export</p><h2>Stay interoperable</h2><p class="lede">Roots should help you move between local backups, Ancestry, RootsMagic, FamilySearch-style workflows, Gramps, Family Tree Maker, and other genealogy tools.</p><div class="downloads"><button id="gedcom">Download sample GEDCOM</button><button id="gedcomx">Download sample GEDCOM X-style JSON</button></div><p class="badge warn">Review living-person and private-source details before exporting a real tree.</p></section>`;
    document.getElementById('gedcom').addEventListener('click', () => download('roots-sample.ged', buildGedcom(), 'text/plain'));
    document.getElementById('gedcomx').addEventListener('click', () => download('roots-sample.gedcomx.json', JSON.stringify({ persons: tree.people, relationships: tree.relationships }, null, 2), 'application/json'));
  }

  setView('start');
})();
