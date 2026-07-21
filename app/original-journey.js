// ============================================================
// THE JOURNEY — cinematic time-and-space visualization of the
// family history. A Three.js globe plays the chronicle: people
// appear at birth, travel along migration arcs, marry, have
// children, and fade at death. Everything on screen is a pure
// function of simulated time, so the slider scrubs both ways.
//
// Evidence rules respected here:
//  - Date ranges animate across their whole window and are
//    labelled with the original "BET ... AND ..." text.
//  - People with no dated facts stay off the globe.
//  - Undocumented moves render as dashed "route unknown" arcs.
//  - Confidence (confirmed/probable/uncertain) shows as a dot
//    on every feed item and person card.
// ============================================================
(function () {
"use strict";

const DEG = Math.PI / 180;
const R = 1; // globe radius

// ------------------------------------------------------------
// small utilities
// ------------------------------------------------------------
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, f) => a + (b - a) * f;
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const MONTHS = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];

// "1935-07-03" | "1935-07" | "1935" -> fractional year
function yearFrac(str) {
  const m = String(str || "").match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/);
  if (!m) return null;
  const y = +m[1];
  if (m[3]) return y + ((+m[2] - 1) + (+m[3] - 1) / 31) / 12;
  if (m[2]) return y + (+m[2] - 0.5) / 12;
  return y + 0.5;
}

// tree.js date value (string or {from,to,kind,original}) ->
// {t, t0, t1, approx, label}
function parseDate(value) {
  if (!value) return null;
  if (typeof value === "string") {
    const t = yearFrac(value);
    if (t == null) return null;
    const exact = /^\d{4}-\d{2}-\d{2}$/.test(value);
    return { t, t0: t, t1: t, approx: !exact, label: fmtDate(value) };
  }
  if (typeof value === "object") {
    const from = value.from ? yearFrac(value.from) : null;
    const to = value.to ? yearFrac(value.to) : null;
    const label = value.original || (from != null && to != null
      ? "between " + fmtDate(value.from) + " and " + fmtDate(value.to)
      : to != null ? "before " + fmtDate(value.to)
      : from != null ? "after " + fmtDate(value.from) : null);
    if (from != null && to != null) return { t: (from + to) / 2, t0: from, t1: to, approx: true, label };
    if (to != null) return { t: to - 0.6, t0: to - 1.2, t1: to, approx: true, label };
    if (from != null) return { t: from + 0.6, t0: from, t1: from + 1.2, approx: true, label };
  }
  return null;
}

const GEDCOM_MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
function fmtDate(d) {
  const m = String(d || "").match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/);
  if (!m) return String(d || "");
  if (m[3]) return (+m[3]) + " " + GEDCOM_MONTHS[+m[2] - 1] + " " + m[1];
  if (m[2]) return GEDCOM_MONTHS[+m[2] - 1] + " " + m[1];
  return m[1];
}

function latLonToVec(lat, lon, r) {
  const phi = (90 - lat) * DEG, theta = (lon + 180) * DEG;
  return new THREE.Vector3(
    -(r || R) * Math.sin(phi) * Math.cos(theta),
    (r || R) * Math.cos(phi),
    (r || R) * Math.sin(phi) * Math.sin(theta));
}

function slerpVec(a, b, f, out) {
  out = out || new THREE.Vector3();
  const d = clamp(a.dot(b), -1, 1);
  const ang = Math.acos(d);
  if (ang < 1e-5) return out.copy(a);
  const s = Math.sin(ang);
  return out.copy(a).multiplyScalar(Math.sin((1 - f) * ang) / s)
    .addScaledVector(b, Math.sin(f * ang) / s);
}

// ------------------------------------------------------------
// boot after data is available (plaintext or decrypted)
// ------------------------------------------------------------
window.ANC.requireData(boot);

function boot() {
const DATA = window.ANCESTRY_DATA;
const P = DATA.people;

// ------------------------------------------------------------
// 1. PLACES
// ------------------------------------------------------------
// Visual anchors for coarse "country" placeholders whose centroid
// falls somewhere unhelpful (NZ's centroid is in Cook Strait; the
// family's unknown-town events all happened in the North Island).
const PLACE_VISUAL_OVERRIDES = { "new-zealand": { lat: -39.9, lon: 176.2 } };

const normPlace = s => String(s || "").toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ").trim();
const placeIndex = [];
for (const [key, item] of Object.entries(DATA.places || {})) {
  const o = PLACE_VISUAL_OVERRIDES[key];
  const rec = {
    key, name: item.name, precision: item.precision || "city",
    lat: o ? o.lat : item.lat, lon: o ? o.lon : item.lon,
    aliases: [item.name].concat(item.aliases || []).map(normPlace),
  };
  rec.vec = latLonToVec(rec.lat, rec.lon, R);
  placeIndex.push(rec);
}
function resolvePlace(place) {
  if (!place) return null;
  const needle = normPlace(place);
  for (const rec of placeIndex) if (rec.aliases.includes(needle)) return rec;
  for (const rec of placeIndex) {
    if (rec.aliases.some(a => a && (needle.includes(a) || a.includes(needle)))) return rec;
  }
  return null;
}
function shortPlace(name) {
  return String(name || "").split(",")[0].trim();
}

// ------------------------------------------------------------
// 2. LINEAGE COLORS
// ------------------------------------------------------------
const LINE_COLORS = {
  bravenboer: "#f2a65a", lems: "#d68f4f", schrijver: "#c9884a", scholtz: "#bd7c42",
  kales: "#ecd06f", vroom: "#dfc35f",
  dykes: "#6fb3e8", stirling: "#5fa3d8",
  morrissey: "#7fd98f",
  connell: "#ef8fae", butcher: "#e26d8f", farrar: "#c95f80",
  johnson: "#b48ae8",
  byrns: "#62dcc8", byrnes: "#62dcc8", rennie: "#4fbfae",
  hawkins: "#52c4b0",
  funnell: "#9aa7c7",
};
function lineColor(person) {
  const key = String((person.name && (person.name.maiden || person.name.last)) || "").toLowerCase();
  if (LINE_COLORS[key]) return LINE_COLORS[key];
  // stable fallback hue from the surname
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) % 360;
  return "hsl(" + h + ", 55%, 65%)";
}
function displayName(p) {
  return [p.name.first, p.name.last].filter(Boolean).join(" ") || p.id;
}
function fullName(p) {
  return [p.name.first, p.name.middle, p.name.last].filter(Boolean).join(" ") || p.id;
}

// ------------------------------------------------------------
// KINSHIP — describe anyone relative to the current viewer
// ("your great-great-grandmother", "your husband’s grandfather",
//  "husband of your 3×great-grandmother", …)
// ------------------------------------------------------------
const ancestorCache = {};
function ancestorDepths(id) {
  if (ancestorCache[id]) return ancestorCache[id];
  const map = new Map();
  (function walk(pid, d) {
    if (!pid || !P[pid]) return;
    if (map.has(pid) && map.get(pid) <= d) return;
    map.set(pid, d);
    walk(P[pid].father, d + 1);
    walk(P[pid].mother, d + 1);
  })(id, 0);
  ancestorCache[id] = map;
  return map;
}
function greatPrefix(n) {
  if (n <= 0) return "";
  if (n <= 3) return "great-".repeat(n);
  return n + "×great-";
}
function ordinalWord(n) {
  return ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth"][n - 1] || n + "th";
}
// a = generations from the viewer up to the common ancestor,
// b = generations from the target up to the same ancestor.
function bloodTerm(a, b, sex) {
  const f = sex === "F";
  if (b === 0) {
    if (a === 1) return f ? "mother" : "father";
    return greatPrefix(a - 2) + (f ? "grandmother" : "grandfather");
  }
  if (a === 0) {
    if (b === 1) return f ? "daughter" : "son";
    return greatPrefix(b - 2) + (f ? "granddaughter" : "grandson");
  }
  if (a === 1 && b === 1) return f ? "sister" : "brother";
  if (b === 1) return greatPrefix(a - 2) + (f ? "aunt" : "uncle");
  if (a === 1) return greatPrefix(b - 2) + (f ? "niece" : "nephew");
  const deg = Math.min(a, b) - 1, rem = Math.abs(a - b);
  return ordinalWord(deg) + " cousin" +
    (rem ? (rem === 1 ? " once removed" : rem === 2 ? " twice removed" : " " + rem + "× removed") : "");
}
function bloodRel(viewerId, targetId) {
  const A = ancestorDepths(viewerId), B = ancestorDepths(targetId);
  let best = null;
  for (const [cid, b] of B) {
    if (!A.has(cid)) continue;
    const a = A.get(cid);
    if (!best || a + b < best.a + best.b || (a + b === best.a + best.b && a < best.a)) best = { a, b, cids: [cid] };
    else if (a === best.a && b === best.b) best.cids.push(cid);
  }
  return best;
}
// "mother" | "father" | null: which of the viewer's parents the
// common ancestor sits behind. Only meaningful when the path climbs
// past the viewer's parents (a >= 2) — so parents, siblings,
// nieces/nephews and descendants stay side-less. Pedigree collapse
// (ancestor on both sides) or mixed couples also yield null.
function bloodSide(viewerId, rel) {
  if (!rel || rel.a < 2) return null;
  const v = P[viewerId];
  const fa = v.father && P[v.father] ? ancestorDepths(v.father) : null;
  const mo = v.mother && P[v.mother] ? ancestorDepths(v.mother) : null;
  let pat = false, mat = false;
  for (const cid of rel.cids) {
    const inF = !!(fa && fa.has(cid)), inM = !!(mo && mo.has(cid));
    if (inF === inM) return null;
    if (inF) pat = true; else mat = true;
  }
  if (pat && mat) return null;
  return pat ? "father" : "mother";
}
// Plain grandparents read naturally ("your maternal grandmother");
// deeper ancestors, aunts/uncles and cousins get a suffix
// ("your great-aunt on your father’s side").
function withSide(term, side) {
  if (!side) return term;
  if (/^grand(?:mother|father)$/.test(term)) return (side === "mother" ? "maternal " : "paternal ") + term;
  return term + " on your " + side + "’s side";
}
function relDescriptor(viewerId, targetId) {
  if (!viewerId || !P[targetId] || !P[viewerId]) return null;
  if (viewerId === targetId) return "you";
  const t = P[targetId];
  const blood = bloodRel(viewerId, targetId);
  if (blood) return "your " + withSide(bloodTerm(blood.a, blood.b, t.sex), bloodSide(viewerId, blood));
  if ((P[viewerId].spouses || []).includes(targetId)) {
    return "your " + (t.sex === "F" ? "wife" : "husband");
  }
  for (const spId of P[viewerId].spouses || []) {
    if (!P[spId]) continue;
    const r = bloodRel(spId, targetId);
    if (r) {
      const term = bloodTerm(r.a, r.b, t.sex);
      if (/^(mother|father|sister|brother)$/.test(term)) return "your " + term + "-in-law";
      return "your " + (P[spId].sex === "F" ? "wife’s" : "husband’s") + " " + term;
    }
  }
  for (const spId of t.spouses || []) {
    if (!P[spId]) continue;
    const r = bloodRel(viewerId, spId);
    if (r) return (t.sex === "F" ? "wife" : "husband") + " of your " + bloodTerm(r.a, r.b, P[spId].sex);
  }
  return null;
}
const relCache = new Map(); // person id -> descriptor for the current viewer
let viewerId = null;
function relOf(pid) { return relCache.get(pid) || null; }
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function compactRel(r) {
  if (!r) return "";
  if (r === "you") return "this is you";
  return r.replace(/^your /, "")
    .replace(/ on your mother’s side$/, " · maternal")
    .replace(/ on your father’s side$/, " · paternal")
    .replace(/(?:great-){2,}/g, m => (m.length / 6) + "×great-");
}

// ------------------------------------------------------------
// 3. EVENTS + ITINERARIES
// ------------------------------------------------------------
const CONF_COLOR = { confirmed: "#7cb08a", probable: "#d4a83a", uncertain: "#c47a52" };
const events = [];   // {t, t0, t1, kind, text, sub, placeRec, personIds, conf, approx, dateLabel, inferred}
const persons = {};  // id -> runtime person model

function addEvent(e) { if (e.t != null) events.push(e); }

// --- pass 1: per-person raw materials -----------------------
for (const p of Object.values(P)) {
  const birth = p.birth ? parseDate(p.birth.date) : null;
  const death = p.death ? parseDate(p.death.date) : null;
  const model = {
    id: p.id, p, color: lineColor(p),
    birth, death,
    stays: [],    // {t, vec, placeRec, kind}
    travels: [],  // {t0, t1, fromRec, toRec, inferred, vessel, conf, dateLabel, approx, names}
    firstDated: null, lastDated: null,
  };
  persons[p.id] = model;

  const touch = t => {
    if (t == null) return;
    model.firstDated = model.firstDated == null ? t : Math.min(model.firstDated, t);
    model.lastDated = model.lastDated == null ? t : Math.max(model.lastDated, t);
  };

  const addStay = (d, place, kind) => {
    const rec = resolvePlace(place);
    if (!d || !rec) return;
    model.stays.push({ t: d.t, vec: rec.vec, placeRec: rec, kind });
    touch(d.t);
  };

  addStay(birth, p.birth && p.birth.place, "birth");
  for (const r of p.residences || []) addStay(parseDate(r.date), r.place, "residence");
  for (const c of p.census || []) addStay(parseDate(c.date), c.place, "census");
  for (const m of p.marriages || []) {
    const d = parseDate(m.date);
    if (d) touch(d.t);
    addStay(d, m.place, "marriage");
  }
  addStay(death, p.death && p.death.place, "death");
  if (death) touch(death.t);
  if (birth) touch(birth.t);

  for (const f of p.facts || []) {
    if (f.type === "immigration") {
      const d = parseDate(f.date);
      const toRec = resolvePlace(f.toPlace || f.place);
      if (!d || !toRec) continue;
      model.travels.push({
        t0: d.t0, t1: d.t1,
        fromRec: resolvePlace(f.fromPlace), toRec,
        inferred: false, vessel: f.vessel || null,
        conf: f.confidence || null, dateLabel: d.label, approx: d.approx,
      });
      touch(d.t1);
    } else if (f.date) {
      const d = parseDate(f.date);
      if (d) touch(d.t); // other dated facts extend the record trail
    }
  }
}

// --- pass 2: parents were present at a child's dated birth ---
for (const p of Object.values(P)) {
  const birth = persons[p.id].birth;
  const rec = resolvePlace(p.birth && p.birth.place);
  if (!birth || !rec) continue;
  for (const parentId of [p.father, p.mother]) {
    const parent = persons[parentId];
    if (!parent) continue;
    parent.stays.push({ t: birth.t, vec: rec.vec, placeRec: rec, kind: "child-birth" });
    parent.firstDated = parent.firstDated == null ? birth.t : Math.min(parent.firstDated, birth.t);
    parent.lastDated = parent.lastDated == null ? birth.t : Math.max(parent.lastDated, birth.t);
  }
}

// --- pass 3: itinerary segments per person -------------------
for (const model of Object.values(persons)) {
  model.visible = model.firstDated != null;
  if (!model.visible) continue;

  model.stays.sort((a, b) => a.t - b.t);

  // clip explicit travel windows so they start after the last stay inside them
  for (const tr of model.travels) {
    const inside = model.stays.filter(s => s.t > tr.t0 && s.t < tr.t1 &&
      (s.t - tr.t0) < (tr.t1 - tr.t0) * 0.85);
    if (inside.length) tr.t0 = inside[inside.length - 1].t + 0.02;
  }

  // walk position states in time order; synthesize dashed moves where
  // consecutive evidence places disagree and no travel covers the gap
  const states = [];
  const controls = model.stays.map(s => ({ kind: "stay", time: s.t, end: s.t, s }))
    .concat(model.travels.map(tr => ({ kind: "travel", time: tr.t0, end: tr.t1, tr })))
    .sort((a, b) => a.time - b.time || a.end - b.end);

  let cur = null; // {vec, placeRec, end}
  for (const c of controls) {
    if (c.kind === "travel") {
      const tr = c.tr;
      // prefer the person's actual previous position when the recorded
      // origin is coarse (country/region) or nearby
      let fromVec = tr.fromRec ? tr.fromRec.vec : null;
      let fromRec = tr.fromRec;
      if (cur && (!fromRec || /country|region/.test(fromRec.precision) ||
          cur.vec.angleTo(fromRec.vec) < 0.07)) {
        fromVec = cur.vec; fromRec = cur.placeRec || fromRec;
      }
      if (!fromVec) { fromVec = tr.toRec.vec; fromRec = tr.toRec; }
      tr.fromVec = fromVec; tr.fromRecUsed = fromRec;
      states.push({ kind: "travel", t0: tr.t0, t1: tr.t1, tr });
      cur = { vec: tr.toRec.vec, placeRec: tr.toRec, end: tr.t1 };
    } else {
      const s = c.s;
      if (cur && cur.vec.angleTo(s.vec) > 0.02 && s.t > cur.end) {
        // undocumented move — dashed inferred arc into the new place
        const dur = Math.min(1.5, Math.max(0.35, (s.t - cur.end) * 0.3));
        const tr = {
          t0: Math.max(cur.end + 0.01, s.t - dur), t1: s.t,
          fromRec: cur.placeRec, fromVec: cur.vec, fromRecUsed: cur.placeRec,
          toRec: s.placeRec, inferred: true, vessel: null, conf: null,
          dateLabel: null, approx: true,
        };
        model.travels.push(tr);
        states.push({ kind: "travel", t0: tr.t0, t1: tr.t1, tr });
      }
      states.push({ kind: "stay", t0: s.t, t1: s.t, s });
      cur = { vec: s.vec, placeRec: s.placeRec, end: s.t };
    }
  }
  model.states = states;

  // lifetime on the globe
  model.appearT = model.birth ? model.birth.t : model.firstDated;
  model.bornKnown = !!model.birth;
  if (model.death) {
    model.deathT = model.death.t;
    model.endT = model.death.t;
  } else if (model.p.death) {          // death recorded but undated: trail ends quietly
    model.deathT = null;
    model.endT = model.lastDated + 5;
  } else if (model.p.living) {
    model.deathT = null; model.endT = Infinity;
  } else if (model.bornKnown) {        // no death info: cap at age 100
    model.deathT = null;
    model.endT = Math.max(model.lastDated + 5, model.appearT + 100);
  } else {
    model.deathT = null;
    model.endT = model.lastDated + 5;
  }
}

// evaluate a person's position at time t -> {vec, placeRec, moving, tr}
function personAt(model, t) {
  let vec = null, placeRec = null, moving = false, tr = null;
  for (const st of model.states) {
    if (st.kind === "stay") {
      if (st.t0 <= t) { vec = st.s.vec; placeRec = st.s.placeRec; moving = false; tr = null; }
      else break;
    } else {
      if (st.t0 <= t && t <= st.t1) {
        const f = clamp((t - st.t0) / Math.max(0.001, st.t1 - st.t0), 0, 1);
        vec = arcPointFor(st.tr, f);
        placeRec = f < 0.5 ? st.tr.fromRecUsed : st.tr.toRec;
        moving = true; tr = st.tr;
      } else if (st.t1 < t) { vec = st.tr.toRec.vec; placeRec = st.tr.toRec; moving = false; tr = null; }
      else break;
    }
  }
  if (!vec && model.states.length) {
    const first = model.states[0];
    vec = first.kind === "stay" ? first.s.vec : first.tr.fromVec;
    placeRec = first.kind === "stay" ? first.s.placeRec : first.tr.fromRecUsed;
  }
  return { vec, placeRec, moving, tr };
}

// --- pass 4: the chronicle (event list) ----------------------
// Events carry structured fields only; the narrative text is
// composed later, relative to whoever is watching (see setViewer).
for (const model of Object.values(persons)) {
  if (!model.visible) continue;
  const p = model.p;

  if (model.birth) {
    addEvent({
      t: model.birth.t, t0: model.birth.t0, t1: model.birth.t1,
      kind: "birth", glyph: "✦",
      pid: p.id, parentPids: [p.father, p.mother].filter(id => P[id]),
      placeRec: resolvePlace(p.birth.place), personIds: [p.id],
      conf: p.birth.confidence, approx: model.birth.approx, dateLabel: model.birth.label,
    });
  } else {
    // emerges from the records — unless that moment IS a child's dated birth
    const t = model.firstDated;
    const coincides = Object.values(P).some(ch =>
      (ch.father === p.id || ch.mother === p.id) &&
      persons[ch.id] && persons[ch.id].birth &&
      Math.abs(persons[ch.id].birth.t - t) < 0.02);
    if (!coincides) {
      addEvent({
        t, t0: t, t1: t, kind: "record", glyph: "◈", pid: p.id,
        placeRec: null, personIds: [p.id],
        conf: "uncertain", approx: true, dateLabel: null,
      });
    }
  }

  if (model.death) {
    addEvent({
      t: model.death.t, t0: model.death.t0, t1: model.death.t1,
      kind: "death", glyph: "✝",
      pid: p.id, age: model.bornKnown ? Math.floor(model.death.t - model.birth.t) : null,
      placeRec: resolvePlace(p.death.place), personIds: [p.id],
      conf: p.death.confidence, approx: model.death.approx, dateLabel: model.death.label,
    });
  }
}

// marriages + divorces (deduped per couple)
const seenCouple = new Set();
for (const p of Object.values(P)) {
  for (const m of p.marriages || []) {
    const key = [p.id, m.spouse].sort().join("|") + "|" + (m.date || "");
    if (seenCouple.has(key)) continue;
    seenCouple.add(key);
    const d = parseDate(m.date);
    const spouse = P[m.spouse];
    if (!d || !spouse) continue;
    addEvent({
      t: d.t, t0: d.t0, t1: d.t1, kind: "marriage", glyph: "❦",
      placeRec: resolvePlace(m.place), personIds: [p.id, m.spouse],
      conf: m.confidence, approx: d.approx, dateLabel: d.label,
    });
    if (m.divorce) {
      const dd = parseDate(m.divorce.date) || parseDate(m.divorce.fileDateRange);
      if (dd) {
        addEvent({
          t: dd.t, t0: dd.t0, t1: dd.t1, kind: "divorce", glyph: "⧉",
          court: m.divorce.court || null,
          placeRec: resolvePlace(m.divorce.place) || null,
          personIds: [p.id, m.spouse],
          conf: m.divorce.confidence, approx: true, dateLabel: dd.label,
        });
      }
    }
  }
}

// migrations — group simultaneous companions heading to the same place
{
  const groups = new Map();
  for (const model of Object.values(persons)) {
    if (!model.visible) continue;
    for (const tr of model.travels) {
      const key = (tr.inferred ? "inf" : "mig") + "|" + tr.toRec.key + "|" +
        tr.t0.toFixed(2) + "|" + tr.t1.toFixed(2);
      if (!groups.has(key)) groups.set(key, { tr, models: [], trs: [] });
      groups.get(key).models.push(model);
      groups.get(key).trs.push(tr);
    }
  }
  for (const { tr, models, trs } of groups.values()) {
    if (tr.inferred && tr.fromRec && tr.fromRec.vec.angleTo(tr.toRec.vec) < 0.04) continue;
    const fromNames = [...new Set(trs.map(t => {
      const rec = t.fromRecUsed || t.fromRec;
      return rec ? shortPlace(rec.name) : null;
    }))].filter(Boolean);
    const t = (tr.t0 + tr.t1) / 2;
    addEvent({
      t, t0: tr.t0, t1: tr.t1,
      kind: tr.inferred ? "inferred" : "migration",
      glyph: tr.inferred ? "…" : "➤",
      fromNames, vessel: tr.vessel || null,
      placeRec: tr.toRec, personIds: models.map(m => m.id),
      conf: tr.conf, approx: tr.approx, dateLabel: tr.dateLabel, inferred: tr.inferred,
      travelRef: tr,
    });
  }
}

events.sort((a, b) => a.t - b.t);
events.forEach((e, i) => { e.index = i; });

// --- narrative composition, relative to the current viewer ----
function subjName(pid, opts = {}) {
  const p = P[pid];
  const nm = opts.full ? fullName(p) : displayName(p);
  const wrap = opts.plain ? (s => s) : (s => "<b>" + esc(s) + "</b>");
  const r = relOf(pid);
  if (r === "you") return { s: wrap(opts.lower ? "you" : "You"), you: true };
  if (r) return { s: (opts.lower ? r : cap(r)) + " " + wrap(nm), you: false };
  return { s: wrap(nm), you: false };
}
// split "your maternal grandmother" / "your …mother on your mother’s
// side" into a side-less core plus the side annotation, so couples
// still merge into "…parents" with a single shared side note.
function splitRelSide(r) {
  let m = r.match(/^(.*)( on your (?:mother|father)’s side)$/);
  if (m) return { core: m[1], side: m[2], prefix: false };
  m = r.match(/^your (maternal|paternal) (.*)$/);
  if (m) return { core: "your " + m[2], side: m[1], prefix: true };
  return { core: r, side: null, prefix: false };
}
function mergeCoupleRel(ra, rb) {
  if (!ra || !rb) return null;
  const A = splitRelSide(ra), B = splitRelSide(rb);
  if (A.side !== B.side) return null;
  const re = /^your (.*)(?:mother|father)(-in-law)?$/;
  const m = A.core.match(re), n = B.core.match(re);
  if (m && n && m[1] === n[1] && (m[2] || "") === (n[2] || "")) {
    const base = "your " + m[1] + "parents" + (m[2] || "");
    if (!A.side) return base;
    return A.prefix ? base.replace(/^your /, "your " + A.side + " ") : base + A.side;
  }
  return null;
}
function groupSubject(pids, opts = {}) {
  const wrap = opts.plain ? (s => s) : (s => "<b>" + esc(s) + "</b>");
  const names = pids.map(id => (opts.full ? fullName(P[id]) : displayName(P[id])));
  let you = false;
  if (pids.length === 2) {
    const merged = mergeCoupleRel(relOf(pids[0]), relOf(pids[1]));
    if (merged) {
      return {
        s: (opts.lower ? merged : cap(merged)) + " " + wrap(names[0]) + " & " + wrap(names[1]),
        plural: true, you: false,
      };
    }
  }
  const parts = pids.map((id, i) => {
    const r = relOf(id);
    if (r === "you") { you = true; return wrap(i === 0 && !opts.lower ? "You" : "you"); }
    if (r) return (i === 0 && !opts.lower ? cap(r) : r) + " " + wrap(names[i]);
    return wrap(names[i]);
  });
  return { s: parts.join(" & "), plural: pids.length > 1 || you, you };
}
// "husband/wife of your X" is circular inside a marriage/divorce sentence
function coupleRel(pid) {
  const r = relOf(pid);
  return r && /^(husband|wife) of your /.test(r) ? null : r;
}
function marriageText(e, plain) {
  const wrap = plain ? (s => s) : (s => "<b>" + esc(s) + "</b>");
  const [a, b] = e.personIds;
  const ra = coupleRel(a), rb = coupleRel(b);
  const na = displayName(P[a]), nb = displayName(P[b]);
  if (ra === "you") return wrap("You") + " marry " + wrap(nb);
  if (rb === "you") return wrap("You") + " marry " + wrap(na);
  const merged = mergeCoupleRel(ra, rb);
  if (merged) return cap(merged) + " " + wrap(na) + " & " + wrap(nb) + " marry";
  const A = ra ? cap(ra) + " " + wrap(na) : wrap(na);
  const B = rb ? wrap(nb) + " (" + (plain ? rb : esc(rb)) + ")" : wrap(nb);
  return A + " marries " + B;
}
function divorceText(e, plain) {
  const wrap = plain ? (s => s) : (s => "<b>" + esc(s) + "</b>");
  const [a, b] = e.personIds;
  const ra = coupleRel(a), rb = coupleRel(b);
  const na = displayName(P[a]), nb = displayName(P[b]);
  if (ra === "you") return wrap("You") + " and " + wrap(nb) + " divorce";
  if (rb === "you") return wrap("You") + " and " + wrap(na) + " divorce";
  const merged = mergeCoupleRel(ra, rb);
  if (merged) return cap(merged) + " " + wrap(na) + " and " + wrap(nb) + " divorce";
  const A = ra ? cap(ra) + " " + wrap(na) : wrap(na);
  const B = rb ? wrap(nb) + " (" + (plain ? rb : esc(rb)) + ")" : wrap(nb);
  return A + " and " + B + " divorce";
}
function composeEventTexts(e) {
  const recName = e.placeRec ? shortPlace(e.placeRec.name) : null;
  const fullPlace = e.placeRec ? e.placeRec.name : null;
  switch (e.kind) {
    case "birth": {
      const subj = subjName(e.pid), subjP = subjName(e.pid, { plain: true, full: true });
      e.text = subj.s + (subj.you ? " are born" : " is born") + (recName ? " in " + esc(recName) : "");
      e.banner = subjP.s + (subjP.you ? " are born" : " is born");
      e.sub = e.parentPids && e.parentPids.length
        ? "to " + groupSubject(e.parentPids, { plain: true, lower: true }).s : null;
      e.bannerSub = [fullPlace, e.sub].filter(Boolean).join(" — ");
      break;
    }
    case "record": {
      const subj = subjName(e.pid), subjP = subjName(e.pid, { plain: true, full: true });
      e.text = subj.s + (subj.you ? " first appear" : " first appears") + " in the record";
      e.banner = subjP.s + (subjP.you ? " enter" : " enters") + " the record";
      e.sub = null;
      e.bannerSub = "earliest dated evidence";
      break;
    }
    case "death": {
      const subj = subjName(e.pid), subjP = subjName(e.pid, { plain: true, full: true });
      const aged = e.age != null ? ", aged " + e.age : "";
      e.text = subj.s + (subj.you ? " die" : " dies") + (recName ? " in " + esc(recName) : "") + aged;
      e.banner = subjP.s + (subjP.you ? " die" : " dies") + aged;
      e.sub = null;
      e.bannerSub = fullPlace;
      break;
    }
    case "marriage": {
      e.text = marriageText(e, false) + (recName ? " — " + esc(recName) : "");
      e.banner = marriageText(e, true);
      e.sub = recName ? null : "place not yet known";
      e.bannerSub = fullPlace || "place not yet known";
      break;
    }
    case "divorce": {
      e.text = divorceText(e, false);
      e.banner = divorceText(e, true);
      e.sub = e.court || null;
      e.bannerSub = e.court || null;
      break;
    }
    case "migration": case "inferred": {
      const g = groupSubject(e.personIds), gp = groupSubject(e.personIds, { plain: true });
      const route = plain => e.inferred
        ? (g.plural ? " make" : " makes") + " for " + (plain ? recName : esc(recName))
        : (e.fromNames.length
            ? " — " + (plain ? e.fromNames.join("/") : esc(e.fromNames.join("/"))) + " → "
            : " arrives — ") + (plain ? recName : esc(recName));
      e.text = g.s + route(false) + (e.vessel ? " aboard the <b>" + esc(e.vessel) + "</b>" : "");
      e.banner = gp.s + route(true);
      e.sub = e.inferred ? "route and date unresolved" : (e.dateLabel && e.approx ? e.dateLabel : null);
      e.bannerSub = e.vessel ? "aboard the " + e.vessel + (e.dateLabel ? " · " + e.dateLabel : "")
        : (e.inferred ? "route and date unresolved" : e.dateLabel);
      break;
    }
  }
}

// timeline bounds
const datedTimes = events.map(e => e.t);
const START = Math.floor(Math.min(...datedTimes) / 10) * 10 - 4;
const END = Math.max(new Date().getFullYear(), Math.ceil(Math.max(...datedTimes))) + 1;

// ------------------------------------------------------------
// 4. THREE SCENE
// ------------------------------------------------------------
const stage = document.getElementById("stage");
function journeyViewport() {
  const rect = stage.getBoundingClientRect();
  return {
    width: Math.max(1, Math.round(rect.width)),
    height: Math.max(1, Math.round(rect.height)),
  };
}
const initialJourneyViewport = journeyViewport();
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(initialJourneyViewport.width, initialJourneyViewport.height);
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070f);
const camera = new THREE.PerspectiveCamera(42, initialJourneyViewport.width / initialJourneyViewport.height, 0.01, 200);

// perspective point-size scale in device pixels: h_dev / (2 tan(fov/2))
function pointScale() {
  return renderer.domElement.height / (2 * Math.tan(camera.fov * DEG / 2));
}
const sizeUniforms = []; // shader uniforms that need pointScale updates

// --- starfield ---
{
  const N = 2200, pos = new Float32Array(N * 3), size = new Float32Array(N), phase = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(40 + Math.random() * 50);
    pos.set([v.x, v.y, v.z], i * 3);
    size[i] = 0.5 + Math.random() * 1.8;
    phase[i] = Math.random() * Math.PI * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  g.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uScale: { value: 1 } },
    transparent: true, depthWrite: false,
    vertexShader: `
      attribute float aSize; attribute float aPhase; varying float vA;
      uniform float uTime; uniform float uScale;
      void main() {
        vA = 0.55 + 0.45 * sin(uTime * 0.8 + aPhase);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * 0.075 * uScale / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.05, d) * vA * 0.85;
        gl_FragColor = vec4(0.75, 0.82, 0.95, a);
      }`,
  });
  scene.add(new THREE.Points(g, mat));
  scene.userData.starMat = mat;
  sizeUniforms.push(mat.uniforms.uScale);
}

// --- base globe with fresnel rim ---
{
  const mat = new THREE.ShaderMaterial({
    uniforms: {},
    vertexShader: `
      varying vec3 vN; varying vec3 vV;
      void main() {
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vN; varying vec3 vV;
      void main() {
        float fr = pow(1.0 - abs(dot(vN, vV)), 2.6);
        vec3 base = vec3(0.030, 0.043, 0.085);
        vec3 rim  = vec3(0.22, 0.34, 0.62);
        gl_FragColor = vec4(base + rim * fr * 0.9, 1.0);
      }`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(R * 0.996, 96, 96), mat));
}

// --- atmosphere glow (backside shell) ---
{
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec3 vN; varying vec3 vV;
      void main() {
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vN; varying vec3 vV;
      void main() {
        float a = pow(max(0.0, 0.72 - dot(vN, vV)), 4.6);
        gl_FragColor = vec4(0.30, 0.45, 0.85, a * 0.34);
      }`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(R * 1.10, 64, 64), mat));
}

// --- land dots from Natural Earth polygons ---
{
  const polys = (window.WORLD_LAND || []).map(rings => rings.map(ring => {
    let minX = 999, maxX = -999, minY = 999, maxY = -999;
    for (const [x, y] of ring) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    return { ring, minX, maxX, minY, maxY };
  }));
  function inRing(lon, lat, r) {
    if (lon < r.minX || lon > r.maxX || lat < r.minY || lat > r.maxY) return false;
    const ring = r.ring;
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function onLand(lon, lat) {
    for (const rings of polys) {
      if (inRing(lon, lat, rings[0])) {
        let hole = false;
        for (let k = 1; k < rings.length; k++) if (inRing(lon, lat, rings[k])) { hole = true; break; }
        if (!hole) return true;
      }
    }
    return false;
  }
  const pts = [];
  const latStep = 0.62;
  for (let lat = -85; lat <= 85; lat += latStep) {
    const lonStep = latStep / Math.max(0.18, Math.cos(lat * DEG));
    for (let lon = -180; lon < 180; lon += lonStep) {
      const jl = lon + (Math.random() - 0.5) * lonStep * 0.35;
      const jt = lat + (Math.random() - 0.5) * latStep * 0.35;
      if (onLand(jl, jt)) {
        const v = latLonToVec(jt, jl, R * 1.001);
        pts.push(v.x, v.y, v.z);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  const rnd = new Float32Array(pts.length / 3);
  for (let i = 0; i < rnd.length; i++) rnd[i] = 0.75 + Math.random() * 0.5;
  g.setAttribute("aR", new THREE.BufferAttribute(rnd, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uScale: { value: 1 } },
    vertexShader: `
      attribute float aR; varying float vR;
      uniform float uScale;
      void main() {
        vR = aR;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aR * 0.0062 * uScale / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float vR;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.12, d);
        vec3 c = mix(vec3(0.22, 0.32, 0.55), vec3(0.34, 0.47, 0.72), vR - 0.75);
        gl_FragColor = vec4(c, a);
      }`,
  });
  scene.add(new THREE.Points(g, mat));
  sizeUniforms.push(mat.uniforms.uScale);
}

// --- arcs for travel segments ---
function arcHeight(from, to) {
  return 0.06 + 0.20 * (from.angleTo(to) / Math.PI);
}
function arcPointFor(tr, f, out) {
  const from = tr.fromVec || (tr.fromRec ? tr.fromRec.vec : tr.toRec.vec);
  const to = tr.toRec.vec;
  const v = slerpVec(from, to, f, out);
  const h = arcHeight(from, to);
  return v.multiplyScalar(R * (1 + h * Math.sin(Math.PI * f)));
}
const ARC_SEGS = 140;
const arcs = []; // {tr, line, mat, color, ownerModels}
{
  const byTravel = new Map();
  for (const model of Object.values(persons)) {
    if (!model.visible) continue;
    for (const tr of model.travels) {
      if (!byTravel.has(tr)) byTravel.set(tr, []);
      byTravel.get(tr).push(model);
    }
  }
  for (const [tr, owners] of byTravel) {
    const positions = new Float32Array((ARC_SEGS + 1) * 3);
    const tmp = new THREE.Vector3();
    for (let i = 0; i <= ARC_SEGS; i++) {
      arcPointFor(tr, i / ARC_SEGS, tmp);
      positions.set([tmp.x, tmp.y, tmp.z], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const color = tr.inferred ? "#8d97b4" : owners[0].color;
    let mat, line;
    if (tr.inferred) {
      mat = new THREE.LineDashedMaterial({
        color, transparent: true, opacity: 0, dashSize: 0.02, gapSize: 0.016,
        depthWrite: false,
      });
      line = new THREE.Line(g, mat);
      line.computeLineDistances();
    } else {
      mat = new THREE.LineBasicMaterial({
        color, transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      line = new THREE.Line(g, mat);
    }
    line.frustumCulled = false;
    scene.add(line);
    arcs.push({ tr, line, mat, ownerModels: owners });
  }
}

// --- person markers (sprites) ---
const texCache = {};
function glowTexture(color, core) {
  const key = color + "|" + core;
  if (texCache[key]) return texCache[key];
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const ctx = c.getContext("2d");
  const grd = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, core);
  grd.addColorStop(0.28, color);
  grd.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grd; ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  texCache[key] = tex;
  return tex;
}
for (const model of Object.values(persons)) {
  if (!model.visible) continue;
  const mat = new THREE.SpriteMaterial({
    map: glowTexture(model.color, "#ffffff"),
    transparent: true, depthWrite: false, opacity: 0,
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.setScalar(0.034);
  sp.visible = false;
  scene.add(sp);
  model.sprite = sp;
  model.spriteMat = mat;
  // deterministic small tangent offset so co-located people don't overlap
  let h = 0; for (const ch of model.id) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  model.offAngle = (h % 360) * DEG;
  model.offRadius = 0.004 + (h % 7) * 0.0016;
}
const memorialTex = glowTexture("rgba(154,167,199,0.8)", "#c9d2e8");

// ------------------------------------------------------------
// EVENT FX — pooled, per-kind visual signatures.
// Every effect below is redrawn each frame as a pure function of
// (state.t - e.t), with deterministic per-slot seeds, so scrubbing
// forwards or backwards can never orphan a visual. Pools are shared
// across kinds; unused slots are hidden at the end of each frame.
//   birth      warm gold bloom + rising sparks
//   marriage   two rose rings slide together and interlock + thread
//   divorce    ring splits into halves that drift apart, thread severs
//   death      slow contracting ring, dimming halo, settling embers
//   migration  comet head + particle trail en route, touchdown ripple
//   inferred   faint staggered double pulse only (uncertain)
//   record     quiet neutral shimmer
// ------------------------------------------------------------
const PULSE_COLORS = {
  birth: "#ffd98a", record: "#c8d2ec", marriage: "#ff9eb2", divorce: "#c9a1ae",
  death: "#9aa7c7", migration: "#7ee0d2", inferred: "#8d97b4",
};

function seededRand(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// flat expanding/contracting rings on the globe surface
const PULSE_POOL = 24;
const pulses = [];
{
  const ringGeo = new THREE.RingGeometry(0.82, 1, 64);
  for (let i = 0; i < PULSE_POOL; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: "#ffffff", transparent: true, opacity: 0,
      side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    pulses.push({ mesh, mat });
  }
}

// half rings — a divorce ring cracks into two of these
const HALF_POOL = 4;
const halfRings = [];
{
  const geo = new THREE.RingGeometry(0.82, 1, 40, 1, -Math.PI / 2, Math.PI);
  for (let i = 0; i < HALF_POOL; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: "#ffffff", transparent: true, opacity: 0,
      side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    scene.add(mesh);
    halfRings.push({ mesh, mat });
  }
}

// soft radial glow discs (birth bloom core, death halo, arrival flash)
const DISC_POOL = 10;
const discs = [];
{
  const geo = new THREE.CircleGeometry(1, 48);
  for (let i = 0; i < DISC_POOL; i++) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(1, 1, 1) }, uAlpha: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uAlpha; varying vec2 vUv;
        void main() {
          float d = length(vUv - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.0, d);
          gl_FragColor = vec4(uColor, a * a * uAlpha);
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    scene.add(mesh);
    discs.push({ mesh, mat });
  }
}

// particle bursts — mode 0: birth sparks rise; mode 1: death embers settle
const BURST_POOL = 8, BURST_N = 26;
const bursts = [];
for (let i = 0; i < BURST_POOL; i++) {
  const dir = new Float32Array(BURST_N * 3);
  const seed = new Float32Array(BURST_N);
  const rnd = seededRand(77 + i * 131);
  for (let k = 0; k < BURST_N; k++) {
    const a = rnd() * Math.PI * 2;
    dir.set([Math.cos(a), Math.sin(a), rnd()], k * 3);
    seed[k] = rnd();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(BURST_N * 3), 3));
  g.setAttribute("aDir", new THREE.BufferAttribute(dir, 3));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(1, 1, 1) }, uP: { value: 0 }, uMode: { value: 0 },
      uR: { value: 0.06 }, uScale: { value: 1 }, uAlpha: { value: 0 },
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 aDir; attribute float aSeed;
      uniform float uP, uMode, uR, uScale;
      varying float vA;
      void main() {
        float p = clamp(uP, 0.0, 1.0);
        vec3 lp;
        if (uMode < 0.5) {
          // birth: sparks ignite at the point, rise and spread, twinkling out
          float e = 1.0 - pow(1.0 - p, 2.2);
          lp = vec3(aDir.xy * e * (0.45 + 0.55 * aSeed) * 0.8,
                    e * (0.55 + 0.45 * aDir.z));
          vA = (1.0 - p) * (0.55 + 0.45 * sin(aSeed * 43.0 + p * 26.0));
        } else {
          // death: embers released above the place settle slowly down
          float e = pow(p, 0.75);
          lp = vec3(aDir.xy * (0.25 + 0.3 * e) * (0.4 + 0.6 * aSeed),
                    (1.0 - e) * (0.5 + 0.5 * aDir.z));
          vA = p < 0.12 ? p / 0.12 : 1.0 - (p - 0.12) / 0.88;
        }
        vec4 mv = modelViewMatrix * vec4(lp * uR, 1.0);
        gl_PointSize = (0.006 + 0.006 * aSeed) * uScale / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uAlpha; varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.06, d) * vA * uAlpha;
        vec3 c = mix(uColor, vec3(1.0), smoothstep(0.22, 0.0, d) * 0.55);
        gl_FragColor = vec4(c, a);
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.visible = false;
  pts.frustumCulled = false;
  scene.add(pts);
  sizeUniforms.push(mat.uniforms.uScale);
  bursts.push({ pts, mat });
}

// comet head + particle trail for explicit migrations (the set pieces)
const COMET_POOL = 5, COMET_N = 30;
const comets = [];
for (let i = 0; i < COMET_POOL; i++) {
  const frac = new Float32Array(COMET_N);
  const seed = new Float32Array(COMET_N);
  const jit = [];
  const rnd = seededRand(913 + i * 57);
  for (let k = 0; k < COMET_N; k++) {
    frac[k] = k / (COMET_N - 1);
    seed[k] = rnd();
    jit.push(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(COMET_N * 3), 3));
  g.setAttribute("aFrac", new THREE.BufferAttribute(frac, 1));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(PULSE_COLORS.migration) },
      uAlpha: { value: 0 }, uScale: { value: 1 }, uTime: { value: 0 },
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aFrac; attribute float aSeed;
      uniform float uScale; uniform float uTime;
      varying float vF; varying float vTw;
      void main() {
        vF = aFrac;
        vTw = 0.75 + 0.25 * sin(uTime * 5.0 + aSeed * 37.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float head = 1.0 - aFrac;
        gl_PointSize = (0.0035 + 0.017 * head * head + 0.003 * aSeed) * uScale / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uAlpha;
      varying float vF; varying float vTw;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.05, d) * (1.0 - vF * 0.92) * vTw * uAlpha;
        vec3 c = mix(uColor, vec3(1.0), smoothstep(0.3, 0.0, d) * (1.0 - vF) * 0.8);
        gl_FragColor = vec4(c, a);
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.visible = false;
  pts.frustumCulled = false;
  scene.add(pts);
  sizeUniforms.push(mat.uniforms.uScale);
  comets.push({ pts, mat, frac, jit });
}

// marriage thread line (reused)
const threadMat = new THREE.LineBasicMaterial({
  color: "#ff9eb2", transparent: true, opacity: 0, depthWrite: false,
  blending: THREE.AdditiveBlending,
});
const threadGeo = new THREE.BufferGeometry();
threadGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(60 * 3), 3));
const threadLine = new THREE.Line(threadGeo, threadMat);
threadLine.frustumCulled = false;
scene.add(threadLine);

// divorce: the two retreating halves of a severed thread
function makeSeverLine() {
  const mat = new THREE.LineBasicMaterial({
    color: PULSE_COLORS.divorce, transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(30 * 3), 3));
  const line = new THREE.Line(geo, mat);
  line.frustumCulled = false;
  scene.add(line);
  return { line, geo, mat };
}
const severA = makeSeverLine(), severB = makeSeverLine();

// ---- per-frame FX drawing helpers (immediate-mode over the pools) ----
const fxA = new THREE.Vector3(), fxT = new THREE.Vector3(), fxT2 = new THREE.Vector3(),
  fxN = new THREE.Vector3(), fxAxis = new THREE.Vector3(), fxOff = new THREE.Vector3();
const fxM = new THREE.Matrix4();
const FX_Z = new THREE.Vector3(0, 0, 1);
let fxRing = 0, fxHalf = 0, fxDisc = 0, fxBurst = 0, fxComet = 0, fxNow = 0;

const easeOut = p => 1 - (1 - p) * (1 - p);
const easeIn = p => p * p;

function fxBegin(now) {
  fxRing = fxHalf = fxDisc = fxBurst = fxComet = 0;
  fxNow = now;
  threadMat.opacity = 0;
  severA.mat.opacity = 0;
  severB.mat.opacity = 0;
}
function fxEnd() {
  for (let i = fxRing; i < PULSE_POOL; i++) pulses[i].mesh.visible = false;
  for (let i = fxHalf; i < HALF_POOL; i++) halfRings[i].mesh.visible = false;
  for (let i = fxDisc; i < DISC_POOL; i++) discs[i].mesh.visible = false;
  for (let i = fxBurst; i < BURST_POOL; i++) bursts[i].pts.visible = false;
  for (let i = fxComet; i < COMET_POOL; i++) comets[i].pts.visible = false;
}

function drawRing(vec, color, scale, opacity, offset) {
  if (fxRing >= PULSE_POOL) return;
  const p = pulses[fxRing++];
  p.mesh.visible = true;
  p.mesh.position.copy(vec).multiplyScalar(1.006);
  if (offset) p.mesh.position.add(offset);
  p.mesh.lookAt(fxA.copy(vec).multiplyScalar(2));
  p.mesh.scale.setScalar(scale);
  p.mat.color.set(color);
  p.mat.opacity = opacity;
}

function drawHalfRing(vec, color, scale, opacity, n, axis, sep, flip) {
  if (fxHalf >= HALF_POOL) return;
  const h = halfRings[fxHalf++];
  h.mesh.visible = true;
  h.mesh.position.copy(vec).multiplyScalar(1.007)
    .addScaledVector(axis, flip ? -sep : sep);
  fxT2.crossVectors(n, axis);
  fxM.makeBasis(axis, fxT2, n);
  h.mesh.quaternion.setFromRotationMatrix(fxM);
  if (flip) h.mesh.rotateZ(Math.PI);
  h.mesh.scale.setScalar(scale);
  h.mat.color.set(color);
  h.mat.opacity = opacity;
}

function drawDisc(vec, color, scale, opacity) {
  if (fxDisc >= DISC_POOL) return;
  const d = discs[fxDisc++];
  d.mesh.visible = true;
  d.mesh.position.copy(vec).multiplyScalar(1.005);
  d.mesh.lookAt(fxA.copy(vec).multiplyScalar(2));
  d.mesh.scale.setScalar(scale);
  d.mat.uniforms.uColor.value.set(color);
  d.mat.uniforms.uAlpha.value = opacity;
}

function drawBurst(vec, color, mode, progress, radius, alpha) {
  if (fxBurst >= BURST_POOL) return;
  const b = bursts[fxBurst++];
  b.pts.visible = true;
  b.pts.position.copy(vec).multiplyScalar(1.004);
  b.pts.quaternion.setFromUnitVectors(FX_Z, fxA.copy(vec).normalize());
  b.mat.uniforms.uColor.value.set(color);
  b.mat.uniforms.uMode.value = mode;
  b.mat.uniforms.uP.value = progress;
  b.mat.uniforms.uR.value = radius;
  b.mat.uniforms.uAlpha.value = alpha;
}

function drawComet(tr, f, alpha) {
  if (fxComet >= COMET_POOL) return;
  const cm = comets[fxComet++];
  cm.pts.visible = true;
  const attr = cm.pts.geometry.getAttribute("position");
  for (let k = 0; k < COMET_N; k++) {
    const fk = Math.max(0, f - cm.frac[k] * 0.16); // trail behind the head
    arcPointFor(tr, fk, fxT);
    const amp = 0.007 * cm.frac[k];                // tail spreads wider
    const j = cm.jit[k];
    attr.setXYZ(k, fxT.x + j.x * amp, fxT.y + j.y * amp, fxT.z + j.z * amp);
  }
  attr.needsUpdate = true;
  cm.mat.uniforms.uAlpha.value = alpha;
  cm.mat.uniforms.uTime.value = fxNow / 1000;
}

// tangent-plane axis at n, preferring the direction toward `toward`
function tangentAxis(n, toward, out) {
  if (toward) {
    out.copy(toward).addScaledVector(n, -toward.dot(n));
    if (out.lengthSq() > 1e-6) return out.normalize();
  }
  out.set(0, 1, 0).cross(n);
  if (out.lengthSq() < 1e-6) out.set(1, 0, 0);
  return out.normalize();
}

function eventAnchor(e) {
  if (e.placeRec) return e.placeRec.vec;
  const m = persons[e.personIds[0]];
  return m ? personAt(m, e.t).vec : null;
}
function spousesAt(e) {
  if (e.personIds.length !== 2) return [null, null];
  const A = persons[e.personIds[0]], B = persons[e.personIds[1]];
  return [
    A && A.visible ? personAt(A, e.t).vec : null,
    B && B.visible ? personAt(B, e.t).vec : null,
  ];
}

const FX_DUR = { birth: 1.6, record: 1.1, marriage: 1.8, divorce: 1.8, death: 2.2 };

// birth: a small star ignites — gold core flash, soft bloom, rising sparks
function drawBirthFX(e) {
  const ph = (state.t - e.t) / FX_DUR.birth;
  if (ph < 0 || ph >= 1) return;
  const vec = eventAnchor(e);
  if (!vec) return;
  const c = PULSE_COLORS.birth;
  drawDisc(vec, c, lerp(0.016, 0.058, easeOut(ph)), 0.55 * Math.pow(1 - ph, 1.6));
  drawRing(vec, c, lerp(0.012, 0.1, easeOut(ph)), 0.6 * (1 - ph));
  drawBurst(vec, c, 0, ph, 0.06, 0.95);
}

// record: quiet neutral shimmer — deliberately understated
function drawRecordFX(e) {
  const ph = (state.t - e.t) / FX_DUR.record;
  if (ph < 0 || ph >= 1) return;
  const vec = eventAnchor(e);
  if (!vec) return;
  const tw = 0.7 + 0.3 * Math.sin(ph * 26 + e.index * 2.3);
  drawRing(vec, PULSE_COLORS.record, lerp(0.007, 0.034, easeOut(ph)), 0.32 * (1 - ph) * tw);
}

// marriage: two rings slide together and interlock; the thread joins them
function drawMarriageFX(e) {
  const ph = (state.t - e.t) / FX_DUR.marriage;
  if (ph < 0 || ph >= 1) return;
  const vec = eventAnchor(e);
  if (!vec) return;
  const c = PULSE_COLORS.marriage;
  const n = fxN.copy(vec).normalize();
  const [pa, pb] = spousesAt(e);
  tangentAxis(n, pa && pb ? fxT.subVectors(pb, pa) : null, fxAxis);
  const conv = easeOut(clamp(ph / 0.55, 0, 1));
  const sep = lerp(0.042, 0.012, conv);
  const a = ph < 0.08 ? ph / 0.08 : 1 - (ph - 0.08) / 0.92;
  drawRing(vec, c, 0.03, 0.8 * a, fxOff.copy(fxAxis).multiplyScalar(sep));
  drawRing(vec, c, 0.03, 0.8 * a, fxOff.copy(fxAxis).multiplyScalar(-sep));
  if (ph >= 0.55) {
    // soft glow blooms at the moment the rings interlock
    const gp = (ph - 0.55) / 0.45;
    drawDisc(vec, c, lerp(0.02, 0.05, easeOut(gp)), 0.4 * (1 - gp));
  }
  if (pa && pb && pa.angleTo(pb) > 0.015) {
    const posAttr = threadGeo.getAttribute("position");
    for (let i = 0; i < 60; i++) {
      const f = i / 59;
      slerpVec(pa, pb, f, fxT).multiplyScalar(1 + 0.05 * Math.sin(Math.PI * f));
      posAttr.setXYZ(i, fxT.x, fxT.y, fxT.z);
    }
    posAttr.needsUpdate = true;
    threadMat.opacity = 0.85 * (1 - ph) * (0.8 + 0.2 * Math.sin(fxNow * 0.006));
  }
}

// divorce: the ring cracks into two halves that drift apart;
// if the spouses are in different places, the thread severs mid-span
function drawDivorceFX(e) {
  const ph = (state.t - e.t) / FX_DUR.divorce;
  if (ph < 0 || ph >= 1) return;
  const vec = eventAnchor(e);
  if (!vec) return;
  const c = PULSE_COLORS.divorce;
  const n = fxN.copy(vec).normalize();
  const [pa, pb] = spousesAt(e);
  tangentAxis(n, pa && pb ? fxT.subVectors(pb, pa) : null, fxAxis);
  const drift = ph < 0.22 ? 0 : easeIn((ph - 0.22) / 0.78) * 0.055;
  const a = ph < 0.08 ? ph / 0.08 : 1 - Math.max(0, ph - 0.3) / 0.7;
  drawHalfRing(vec, c, 0.042, 0.7 * a, n, fxAxis, drift, false);
  drawHalfRing(vec, c, 0.042, 0.7 * a, n, fxAxis, drift, true);
  if (pa && pb && pa.angleTo(pb) > 0.015) {
    const cut = 0.5 * clamp((ph - 0.12) / 0.7, 0, 1);
    const lift = 0.05 * (1 - ph * 0.6); // severed ends sag toward the globe
    const segA = severA.geo.getAttribute("position");
    const segB = severB.geo.getAttribute("position");
    for (let i = 0; i < 30; i++) {
      const fA = (i / 29) * (0.5 - cut);
      slerpVec(pa, pb, fA, fxT).multiplyScalar(1 + lift * Math.sin(Math.PI * fA));
      segA.setXYZ(i, fxT.x, fxT.y, fxT.z);
      const fB = 1 - (i / 29) * (0.5 - cut);
      slerpVec(pa, pb, fB, fxT).multiplyScalar(1 + lift * Math.sin(Math.PI * fB));
      segB.setXYZ(i, fxT.x, fxT.y, fxT.z);
    }
    segA.needsUpdate = true;
    segB.needsUpdate = true;
    severA.mat.opacity = severB.mat.opacity = 0.7 * (1 - ph);
  }
}

// death: somber and slow — a ring contracts inward under a dimming
// halo while embers settle onto the place
function drawDeathFX(e) {
  const ph = (state.t - e.t) / FX_DUR.death;
  if (ph < 0 || ph >= 1) return;
  const vec = eventAnchor(e);
  if (!vec) return;
  const c = PULSE_COLORS.death;
  drawRing(vec, c, lerp(0.085, 0.006, easeOut(ph)), 0.45 * (1 - ph));
  drawDisc(vec, c, lerp(0.07, 0.018, ph), 0.26 * Math.pow(1 - ph, 1.3));
  drawBurst(vec, c, 1, ph, 0.05, 0.55);
}

// migration: comet head + trailing glow riding the arc, then a
// confident double touchdown ripple at the destination
function drawMigrationFX(e) {
  const tr = e.travelRef;
  if (!tr) return;
  const c = PULSE_COLORS.migration;
  if (state.t > tr.t0 && state.t < tr.t1) {
    const f = (state.t - tr.t0) / (tr.t1 - tr.t0);
    drawComet(tr, f, clamp(Math.min(f, 1 - f) / 0.06, 0, 1));
  }
  const rp = (state.t - tr.t1) / 0.9;
  if (rp >= 0 && rp < 1) {
    const dest = tr.toRec.vec;
    drawRing(dest, c, lerp(0.012, 0.125, easeOut(rp)), 0.8 * (1 - rp));
    const rp2 = (rp - 0.22) / 0.78;
    if (rp2 >= 0) drawRing(dest, c, lerp(0.01, 0.085, easeOut(rp2)), 0.5 * (1 - rp2));
    if (rp < 0.3) drawDisc(dest, c, 0.045, 0.5 * (1 - rp / 0.3));
  }
}

// inferred journey: no comet, no triumphant arrival — just a faint,
// staggered double pulse that reads as "perhaps"
function drawInferredFX(e) {
  const tr = e.travelRef;
  if (!tr) return;
  const rp = (state.t - tr.t1) / 1.3;
  if (rp < 0 || rp >= 1) return;
  const c = PULSE_COLORS.inferred;
  drawRing(tr.toRec.vec, c, lerp(0.01, 0.055, easeOut(rp)), 0.22 * (1 - rp));
  const rp2 = (rp - 0.35) / 0.65;
  if (rp2 >= 0) drawRing(tr.toRec.vec, c, lerp(0.008, 0.04, easeOut(rp2)), 0.16 * (1 - rp2));
}

// ------------------------------------------------------------
// 5. CAMERA CONTROLLER
// ------------------------------------------------------------
const cam = {
  theta: 0, phi: Math.PI / 2, dist: 3.4,
  tTheta: 0, tPhi: Math.PI / 2, tDist: 3.1,
  userHoldUntil: 0,
};

function aimAtVec(v, dist) {
  const n = v.clone().normalize();
  const phi = Math.acos(clamp(n.y, -1, 1));
  let theta = Math.atan2(n.z, n.x);
  let d = theta - (cam.tTheta % (Math.PI * 2));
  d = ((d + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  cam.tTheta = cam.tTheta + d;
  cam.tPhi = clamp(phi, 0.25, Math.PI - 0.25);
  if (dist) cam.tDist = dist;
}

let dragging = false, lastX = 0, lastY = 0, downX = 0, downY = 0;
renderer.domElement.addEventListener("pointerdown", e => {
  dragging = true; lastX = downX = e.clientX; lastY = downY = e.clientY;
  renderer.domElement.setPointerCapture(e.pointerId);
});
renderer.domElement.addEventListener("pointermove", e => {
  if (!dragging) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  lastX = e.clientX; lastY = e.clientY;
  const k = 0.0042 * (cam.dist - 0.9);
  cam.tTheta += dx * k;
  cam.tPhi = clamp(cam.tPhi - dy * k, 0.25, Math.PI - 0.25);
  cam.userHoldUntil = performance.now() + 6000;
});
renderer.domElement.addEventListener("pointerup", e => {
  dragging = false;
  if (Math.hypot(e.clientX - downX, e.clientY - downY) < 5) setFocus(null);
});
renderer.domElement.addEventListener("wheel", e => {
  e.preventDefault();
  cam.tDist = clamp(cam.tDist * (1 + e.deltaY * 0.0011), 1.45, 6);
  cam.userHoldUntil = performance.now() + 6000;
}, { passive: false });

// ------------------------------------------------------------
// 6. TIME ENGINE + UI STATE
// ------------------------------------------------------------
const state = {
  t: START,
  playing: false,
  speed: 1,
  follow: true,
  focusId: null,
  lastBannerIdx: -1,
  bannerHoldUntil: 0,
  scrubbing: false,
  wasPlaying: false,
  started: false,
};
const BASE_YEARS_PER_SEC = 2.4;
const eventTimes = events.map(e => e.t);

function nearestEventDistance(t) {
  // binary search over sorted event times
  let lo = 0, hi = eventTimes.length - 1;
  if (!eventTimes.length) return 99;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (eventTimes[mid] < t) lo = mid + 1; else hi = mid;
  }
  const after = Math.abs(eventTimes[lo] - t);
  const before = lo > 0 ? Math.abs(eventTimes[lo - 1] - t) : 99;
  return Math.min(after, before);
}
function nextEventAfter(t) {
  for (const e of events) if (e.t > t + 0.001) return e;
  return null;
}

// ------------------------------------------------------------
// 7. HUD / DOM
// ------------------------------------------------------------
const $ = id => document.getElementById(id);
const yrEl = $("yr"), seasonEl = $("season"), aliveEl = $("alive-count"), nowLabel = $("now-label");
const labelsRoot = $("labels");
const feedEl = $("feed"), feedList = $("feed-list");
const castEl = $("cast"), castList = $("cast-list"), castYear = $("cast-year");
const legendEl = $("legend");
const bannerEl = $("banner"), bannerKind = $("banner-kind"), bannerMain = $("banner-main"), bannerSub = $("banner-sub");
const playBtn = $("btn-play");

// feed DOM
const KIND_LABEL = {
  birth: "Birth", record: "First record", marriage: "Marriage", divorce: "Divorce",
  death: "Death", migration: "Migration", inferred: "Journey",
};
for (const e of events) {
  const div = document.createElement("div");
  div.className = "feed-item";
  div.innerHTML =
    '<div class="fi-year' + (e.approx ? " approx" : "") + '">' + (e.approx ? "~" : "") + Math.floor(e.t) + "</div>" +
    '<div class="fi-glyph" style="color:' + (PULSE_COLORS[e.kind] || "#fff") + '">' + e.glyph + "</div>" +
    '<div class="fi-text"></div>';
  div.addEventListener("click", () => {
    jumpTo(e.t - 0.4, e);
  });
  feedList.appendChild(div);
  e.el = div;
  e.textEl = div.querySelector(".fi-text");
}
function renderFeedItem(e) {
  const icon = e.placeRec ? window.PLACE_ICONS.iconFor(e.placeRec.name) : "";
  e.textEl.innerHTML = e.text +
    (e.sub ? '<div class="fi-place">' + esc(e.sub) + icon + "</div>" : icon) +
    (e.conf ? '<span class="fi-conf" style="background:' + CONF_COLOR[e.conf] + '" title="' + e.conf + '"></span>' : "");
}
let feedUserScrollAt = 0;
feedList.addEventListener("scroll", () => { feedUserScrollAt = performance.now(); }, { passive: true });

// legend family lines — rebuilt on every viewer change so each line
// can carry its side relative to the current viewer
function lineSideLabel(models) {
  const blood = new Set(), marital = new Set();
  const spouses = (P[viewerId].spouses || []).filter(id => P[id]);
  for (const m of models) {
    const rel = bloodRel(viewerId, m.id);
    if (rel) {
      const side = bloodSide(viewerId, rel);
      if (side) blood.add(side);
      // side-less blood relatives (you, parents, kids…) don't vote
      continue;
    }
    for (const spId of spouses) {
      if (bloodRel(spId, m.id)) marital.add(P[spId].sex === "F" ? "wife" : "husband");
    }
  }
  if (blood.size === 1) return [...blood][0] + "’s side";
  if (blood.size === 0 && marital.size === 1) return [...marital][0] + "’s side";
  return null;
}
function renderLegendLines() {
  const seen = new Map(); // surname -> {color, models}
  for (const model of Object.values(persons)) {
    if (!model.visible) continue;
    const surname = (model.p.name.maiden || model.p.name.last || "?");
    if (!seen.has(surname)) seen.set(surname, { color: model.color, models: [] });
    seen.get(surname).models.push(model);
  }
  $("legend-lines").innerHTML = [...seen.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([n, g]) => {
      const side = lineSideLabel(g.models);
      return '<div class="lg-row"><span class="lg-dot" style="background:' + g.color + '"></span> ' + esc(n) +
        (side ? '<span class="lg-side">— ' + esc(side) + "</span>" : "") + "</div>";
    })
    .join("");
}

// panel toggles
function toggle(btn, el, startHidden) {
  const b = $(btn);
  if (!startHidden) b.classList.add("active");
  b.addEventListener("click", () => {
    const hidden = el.classList.toggle("hidden");
    b.classList.toggle("active", !hidden);
    if (el === legendEl) { el.classList.toggle("show", !hidden); }
    if (el === castEl && !hidden) {
      if (events[0] && state.t < events[0].t) {
        state.t = events[0].t;
        state.lastBannerIdx = indexBefore(state.t);
      }
      updateCast();
    }
  });
}
toggle("btn-cast", castEl, true);
toggle("btn-feed", feedEl, false);
// legend uses .show
{
  const b = $("btn-legend");
  b.addEventListener("click", () => {
    const show = legendEl.classList.toggle("show");
    b.classList.toggle("active", show);
  });
}
$("btn-follow").addEventListener("click", () => {
  state.follow = !state.follow;
  $("btn-follow").classList.toggle("active", state.follow);
});

// playback controls
function setPlaying(v) {
  state.playing = v;
  playBtn.textContent = v ? "❚❚" : "▶";
}
playBtn.addEventListener("click", () => setPlaying(!state.playing));
$("btn-restart").addEventListener("click", () => {
  state.t = START; state.lastBannerIdx = -1; setPlaying(true);
});
$("btn-next").addEventListener("click", () => {
  const e = nextEventAfter(state.t);
  if (e) jumpTo(e.t - 0.25, e);
});
const SPEED_STEPS = [0.25, 0.5, 1, 2, 4];
function setSpeed(v) {
  state.speed = v;
  document.querySelectorAll(".speed-btn").forEach(x =>
    x.classList.toggle("active", parseFloat(x.dataset.speed) === v));
}
for (const b of document.querySelectorAll(".speed-btn")) {
  b.addEventListener("click", () => setSpeed(parseFloat(b.dataset.speed)));
}
function stepSpeed(dir) {
  const i = clamp(SPEED_STEPS.indexOf(state.speed) + dir, 0, SPEED_STEPS.length - 1);
  setSpeed(SPEED_STEPS[i]);
}
document.addEventListener("keydown", e => {
  if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
  if (e.code === "Space") { e.preventDefault(); setPlaying(!state.playing); }
  if (e.key === "ArrowRight") state.t = clamp(state.t + (e.shiftKey ? 10 : 1), START, END);
  if (e.key === "ArrowLeft") state.t = clamp(state.t - (e.shiftKey ? 10 : 1), START, END);
  if (e.key === "n") { const ev = nextEventAfter(state.t); if (ev) jumpTo(ev.t - 0.25, ev); }
  if (e.key === "-" || e.key === "_") stepSpeed(-1);
  if (e.key === "+" || e.key === "=") stepSpeed(1);
});

function jumpTo(t, e) {
  state.t = clamp(t, START, END);
  state.lastBannerIdx = e ? e.index - 1 : indexBefore(state.t);
  if (e) {
    showBanner(e);
    const target = e.placeRec ? e.placeRec.vec
      : (persons[e.personIds[0]] && personAt(persons[e.personIds[0]], e.t).vec);
    if (target) aimAtVec(target, 2.3);
  }
}
function indexBefore(t) {
  let i = -1;
  for (const e of events) { if (e.t <= t) i = e.index; else break; }
  return i;
}

// banner — dwell scales with playback speed so slower speeds give
// longer reading time (¼× ≈ 6.8s, 1× ≈ 3.4s, 4× ≈ 1.7s per event)
function bannerDwell() {
  return 3400 / Math.sqrt(state.speed);
}
function showBanner(e) {
  bannerKind.textContent = (e.approx ? "≈ " : "") + Math.floor(e.t) + " · " + (KIND_LABEL[e.kind] || "Event");
  bannerMain.textContent = e.banner;
  const subText = [e.bannerSub, e.dateLabel && e.approx ? e.dateLabel : null]
    .filter(Boolean).join(" · ");
  const icon = e.placeRec ? window.PLACE_ICONS.iconFor(e.placeRec.name) : "";
  bannerSub.innerHTML = icon + esc(subText);
  bannerEl.classList.add("show");
  state.bannerHoldUntil = performance.now() + bannerDwell();
}

// intro (also reachable later via the "You: …" chip to switch viewer)
$("intro-play").addEventListener("click", () => {
  $("intro").classList.add("gone");
  state.started = true;
  state.t = START;
  state.lastBannerIdx = -1;
  setPlaying(true);
});
$("intro-skip").addEventListener("click", () => {
  const resuming = state.started;
  $("intro").classList.add("gone");
  state.started = true;
  if (!resuming) {
    state.t = END;
    state.lastBannerIdx = events.length - 1;
  }
  setPlaying(false);
});
$("intro-sub").textContent =
  "From " + Math.floor(events[0].t) + " to today — " +
  Object.values(persons).filter(m => m.visible).length + " documented lives, " +
  arcs.filter(a => !a.tr.inferred).length + " recorded migrations across the planet. " +
  "Press play and watch the family story unfold, or scrub through time yourself.";
$("intro-play").innerHTML = "▶ &nbsp;Begin in " + Math.floor(events[0].t);
function openIntro() {
  setPlaying(false);
  if (state.started) {
    $("intro-skip").textContent = "continue where you left off";
    $("intro-play").innerHTML = "▶ &nbsp;Restart from " + Math.floor(events[0].t);
  }
  $("viewer-select").value = viewerId;
  $("intro").classList.remove("gone");
}
$("btn-viewer").addEventListener("click", openIntro);

// ------------------------------------------------------------
// 8. SCRUBBER
// ------------------------------------------------------------
const scrub = $("scrubber"), scrubCanvas = $("scrub-canvas"),
  scrubHandle = $("scrub-handle"), scrubTip = $("scrub-tip");
let scrubW = 0, scrubH = 0;

function drawScrubber() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  scrubW = scrub.clientWidth; scrubH = scrub.clientHeight;
  scrubCanvas.width = scrubW * dpr; scrubCanvas.height = scrubH * dpr;
  const ctx = scrubCanvas.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, scrubW, scrubH);
  const x = t => (t - START) / (END - START) * scrubW;
  const baseY = scrubH - 14;

  // histogram of events per year
  const counts = {};
  for (const e of events) {
    const y = Math.floor(e.t);
    counts[y] = (counts[y] || 0) + 1;
  }
  const maxC = Math.max(...Object.values(counts));
  for (const [y, c] of Object.entries(counts)) {
    const h = 6 + (baseY - 16) * (c / maxC) * 0.85;
    ctx.fillStyle = "rgba(232,196,122,.5)";
    ctx.fillRect(x(+y + 0.5) - 1.25, baseY - h, 2.5, h);
  }

  // axis + ticks
  ctx.strokeStyle = "rgba(122,138,180,.4)";
  ctx.beginPath(); ctx.moveTo(0, baseY + 0.5); ctx.lineTo(scrubW, baseY + 0.5); ctx.stroke();
  ctx.fillStyle = "rgba(141,151,180,.9)";
  ctx.font = "10px 'Avenir Next', system-ui, sans-serif";
  ctx.textAlign = "center";
  const startDecade = Math.ceil(START / 10) * 10;
  for (let y = startDecade; y <= END; y += 10) {
    const big = y % 50 === 0;
    ctx.strokeStyle = big ? "rgba(122,138,180,.55)" : "rgba(122,138,180,.28)";
    ctx.beginPath(); ctx.moveTo(x(y) + 0.5, baseY); ctx.lineTo(x(y) + 0.5, baseY + (big ? 6 : 4)); ctx.stroke();
    if (big) ctx.fillText(String(y), x(y), baseY + 14 + 0);
  }
}
drawScrubber();

function scrubTimeFromEvent(e) {
  const rect = scrub.getBoundingClientRect();
  const f = clamp((e.clientX - rect.left) / rect.width, 0, 1);
  return START + f * (END - START);
}
scrub.addEventListener("pointerdown", e => {
  state.scrubbing = true;
  state.wasPlaying = state.playing;
  setPlaying(false);
  state.t = scrubTimeFromEvent(e);
  state.lastBannerIdx = indexBefore(state.t);
  scrub.setPointerCapture(e.pointerId);
});
scrub.addEventListener("pointermove", e => {
  const rect = scrub.getBoundingClientRect();
  const t = scrubTimeFromEvent(e);
  scrubTip.style.display = "block";
  scrubTip.style.left = (e.clientX - rect.left) + "px";
  scrubTip.textContent = Math.floor(t);
  if (state.scrubbing) {
    state.t = t;
    state.lastBannerIdx = indexBefore(state.t);
  }
});
scrub.addEventListener("pointerleave", () => { scrubTip.style.display = "none"; });
scrub.addEventListener("pointerup", () => {
  state.scrubbing = false;
  if (state.wasPlaying) setPlaying(true);
});

// ------------------------------------------------------------
// 9. PERSON FOCUS
// ------------------------------------------------------------
const pcEl = $("person-card");
function setFocus(id) {
  state.focusId = id;
  if (!id) { pcEl.classList.remove("show"); return; }
  const model = persons[id];
  const p = model.p;
  const context = { id, name: fullName(p) };
  window.MyFamilyTreeShell?.setSelectedPerson?.(context, { source: "journey-focus" });
  document.dispatchEvent(new CustomEvent("mft:page-context", {
    detail: { personId: context.id, personName: context.name, eventTime: state.t },
  }));
  $("pc-name").textContent = fullName(p);
  const line = p.name.maiden || p.name.last || "";
  const rel = relCache.get(id);
  $("pc-line").textContent = line + " line" + (p.living ? " · living" : "") +
    (rel === "you" ? " · this is you" : rel ? " · " + rel : "");
  const rows = [];
  const conf = c => c ? '<span class="conf" style="background:' + (CONF_COLOR[c] || "#888") + '" title="' + c + '"></span>' : "";
  const picon = place => place ? window.PLACE_ICONS.iconFor(place) : "";
  if (p.birth && (p.birth.date || p.birth.place)) {
    rows.push('<div class="pc-fact"><span class="g">✦</span>' +
      esc([p.birth.date ? fmtDate(p.birth.date) : "date unknown", p.birth.place && shortPlace(p.birth.place)].filter(Boolean).join(" — ")) +
      picon(p.birth.place) + conf(p.birth.confidence) + "</div>");
  }
  for (const m of p.marriages || []) {
    const sp = P[m.spouse];
    rows.push('<div class="pc-fact"><span class="g">❦</span>' +
      esc((sp ? displayName(sp) : "?") + (m.date ? ", " + fmtDate(m.date) : "") + (m.place ? " — " + shortPlace(m.place) : "")) +
      picon(m.place) + conf(m.confidence) + "</div>");
  }
  for (const tr of model.travels) {
    if (tr.inferred) continue;
    rows.push('<div class="pc-fact"><span class="g">➤</span>' +
      esc((tr.fromRec ? shortPlace(tr.fromRec.name) + " → " : "→ ") + shortPlace(tr.toRec.name) +
        (tr.vessel ? " (" + tr.vessel + ")" : "") + (tr.dateLabel ? ", " + tr.dateLabel : "")) +
      conf(tr.conf) + "</div>");
  }
  if (p.death && (p.death.date || p.death.place)) {
    rows.push('<div class="pc-fact"><span class="g">✝</span>' +
      esc([p.death.date ? fmtDate(p.death.date) : "date unknown", p.death.place && shortPlace(p.death.place)].filter(Boolean).join(" — ")) +
      picon(p.death.place) + conf(p.death.confidence) + "</div>");
  } else if (!p.living && !p.death) {
    rows.push('<div class="pc-fact"><span class="g">…</span>record trail ends; death not yet found</div>');
  }
  if (p.occupation) rows.push('<div class="pc-fact"><span class="g">⚒</span>' + esc(p.occupation) + "</div>");
  $("pc-facts").innerHTML = rows.join("");
  $("pc-open").href = "index.html#" + encodeURIComponent(id);
  pcEl.classList.add("show");
}
$("pc-close").addEventListener("click", () => setFocus(null));

// ------------------------------------------------------------
// 10. PER-FRAME UPDATE
// ------------------------------------------------------------
const labelPool = {};   // person id -> div
function labelFor(model) {
  if (labelPool[model.id]) return labelPool[model.id];
  const div = document.createElement("div");
  div.className = "plabel";
  div.innerHTML = '<span class="dot" style="background:' + model.color + '"></span>' +
    '<span class="nm">' + esc(displayName(model.p)) + '</span><span class="age"></span>' +
    '<span class="rel"></span>';
  div.addEventListener("click", ev => { ev.stopPropagation(); setFocus(model.id); aimAtVec(personAt(model, state.t).vec || model.stays[0].vec, 2.1); });
  labelsRoot.appendChild(div);
  labelPool[model.id] = div;
  updateLabelRel(model.id, div);
  return div;
}
function updateLabelRel(pid, lbl) {
  const r = relCache.get(pid);
  lbl.querySelector(".rel").textContent = compactRel(r);
  lbl.title = r && r !== "you" ? cap(r) : "";
}

// ---- place badges (pooled) ----
// Regional icon chips (windmill for Rotterdam, apple for Hawke's
// Bay, …) that fade in near an event's location when it fires.
// Visibility is a pure function of simulated time, so scrubbing
// backwards or jumping around can never strand a badge on screen.
const BADGE_DUR = 2.2;   // simulated years a badge stays up (matches the feed's "current" window)
const BADGE_POOL = 2;
const placeBadges = [];
for (let i = 0; i < BADGE_POOL; i++) {
  const div = document.createElement("div");
  div.className = "place-badge";
  labelsRoot.appendChild(div);
  placeBadges.push({ el: div, eventIndex: -1 });
}

const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpV3 = new THREE.Vector3();
let lastFrame = performance.now();
let lastPanelUpdate = 0;
let lastSimT = state.t;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  const t = state.t;

  // ---- advance time (adaptive warp near events) ----
  if (state.playing && !state.scrubbing) {
    const d = nearestEventDistance(t);
    const warp = lerp(0.16, 1, clamp((d - 0.25) / 1.6, 0, 1));
    let next = clamp(t + dt * BASE_YEARS_PER_SEC * state.speed * warp, START, END);
    // Story pacing: the clock may not race past an event whose banner
    // hasn't had its reading time yet. Park just before the next untold
    // event; if a same-moment cluster was crossed, crawl until the
    // banner queue drains. This is what keeps dense years readable.
    const pending = events[state.lastBannerIdx + 1];
    if (pending && now < state.bannerHoldUntil - 900) {
      if (t < pending.t) {
        next = Math.min(next, Math.max(t, pending.t - 0.015));
      } else if (pending.t > t - 2.2) {
        next = t + (next - t) * 0.05;
      }
    }
    state.t = next;
    if (state.t >= END) setPlaying(false);
  }

  // ---- banners for newly crossed events ----
  if (state.playing) {
    for (let i = state.lastBannerIdx + 1; i < events.length; i++) {
      const e = events[i];
      if (e.t > state.t) break;
      if (e.t < state.t - 2.2) { state.lastBannerIdx = i; continue; } // stale — drop
      if (now >= state.bannerHoldUntil - 900) { // allow slight overlap
        state.lastBannerIdx = i;
        showBanner(e);
        if (state.follow) {
          const target = e.placeRec ? e.placeRec.vec
            : (persons[e.personIds[0]] && personAt(persons[e.personIds[0]], e.t).vec);
          if (target && now > cam.userHoldUntil) aimAtVec(target, 2.25);
        }
        break;
      } else break;
    }
  }
  if (state.t < lastSimT - 0.001) state.lastBannerIdx = indexBefore(state.t); // scrubbed back
  lastSimT = state.t;
  if (now > state.bannerHoldUntil) bannerEl.classList.remove("show");

  // ---- cinematic camera: follow active traveller between banners ----
  if (state.playing && state.follow && now > cam.userHoldUntil) {
    let travelVec = null;
    for (const model of Object.values(persons)) {
      if (!model.visible || state.t < model.appearT || state.t > model.endT) continue;
      const pos = personAt(model, state.t);
      if (pos.moving && pos.vec) { travelVec = pos.vec; break; }
    }
    if (travelVec) aimAtVec(travelVec, 2.5);
  }
  if (state.focusId && state.playing) {
    const fm = persons[state.focusId];
    const pos = personAt(fm, state.t);
    if (pos.vec && now > cam.userHoldUntil) aimAtVec(pos.vec, 2.2);
  }

  // idle drift when paused and untouched
  if (!state.playing && now > cam.userHoldUntil + 2500 && !state.scrubbing) {
    cam.tTheta += dt * 0.02;
  }

  // ---- camera damping ----
  const ease = 1 - Math.exp(-dt * 3.2);
  cam.theta += (cam.tTheta - cam.theta) * ease;
  cam.phi += (cam.tPhi - cam.phi) * ease;
  cam.dist += (cam.tDist - cam.dist) * ease;
  camera.position.set(
    cam.dist * Math.sin(cam.phi) * Math.cos(cam.theta),
    cam.dist * Math.cos(cam.phi),
    cam.dist * Math.sin(cam.phi) * Math.sin(cam.theta));
  camera.lookAt(0, 0, 0);
  scene.userData.starMat.uniforms.uTime.value = now / 1000;

  // ---- people ----
  let aliveCount = 0;
  const labelJobs = [];
  for (const model of Object.values(persons)) {
    if (!model.visible) { continue; }
    const sp = model.sprite;
    const born = state.t >= model.appearT;
    const dead = model.deathT != null && state.t >= model.deathT;
    const trailEnded = model.deathT == null && state.t > model.endT;

    if (!born || (trailEnded && !dead)) {
      // not yet born, or record trail quietly ended
      sp.visible = false;
      const lbl = labelPool[model.id];
      if (lbl) lbl.style.opacity = "0";
      continue;
    }

    const pos = personAt(model, state.t);
    if (!pos.vec) { sp.visible = false; continue; }

    // tangent offset to separate co-located markers
    tmpV.copy(pos.vec).normalize();
    tmpV2.set(0, 1, 0).cross(tmpV).normalize();
    if (tmpV2.lengthSq() < 0.1) tmpV2.set(1, 0, 0);
    tmpV3.copy(tmpV).cross(tmpV2).normalize();
    const off = pos.moving ? 0 : model.offRadius;
    const px = tmpV.clone().multiplyScalar(pos.vec.length())
      .addScaledVector(tmpV2, Math.cos(model.offAngle) * off)
      .addScaledVector(tmpV3, Math.sin(model.offAngle) * off);
    sp.position.copy(px).multiplyScalar(pos.moving ? 1 : 1.012);

    if (dead) {
      sp.visible = true;
      sp.material.map = memorialTex;
      const since = state.t - model.deathT;
      sp.material.opacity = clamp(0.5 - since * 0.02, 0.16, 0.5);
      sp.scale.setScalar(0.016);
    } else {
      aliveCount++;
      sp.visible = true;
      sp.material.map = glowTexture(model.color, "#ffffff");
      const sinceBirth = state.t - model.appearT;
      const pop = clamp(sinceBirth / 0.5, 0, 1);
      const focus = state.focusId === model.id;
      const dimmed = state.focusId && !focus;
      sp.material.opacity = (dimmed ? 0.3 : 0.95);
      sp.scale.setScalar((0.026 + 0.014 * (1 - Math.pow(1 - pop, 3)) + (focus ? 0.016 : 0)) *
        (pos.moving ? 1.25 : 1));
      labelJobs.push({ model, pos: sp.position, moving: pos.moving, focus, dimmed });
    }
  }

  // ---- labels (project + collide) ----
  const w = renderer.domElement.clientWidth || stage.clientWidth;
  const h = renderer.domElement.clientHeight || stage.clientHeight;
  const placed = [];
  const camPos = camera.position;
  labelJobs.sort((a, b) => a.pos.distanceToSquared(camPos) - b.pos.distanceToSquared(camPos));
  const seenIds = new Set();
  for (const job of labelJobs) {
    seenIds.add(job.model.id);
    const lbl = labelFor(job.model);
    // visible only on the front hemisphere
    tmpV.copy(job.pos);
    const facing = tmpV.dot(camPos) > tmpV.lengthSq() * 0.92;
    if (!facing) { lbl.style.opacity = "0"; lbl.style.pointerEvents = "none"; continue; }
    tmpV.project(camera);
    let x = (tmpV.x + 1) / 2 * w, y = (1 - tmpV.y) / 2 * h - 14;
    if (x < -50 || x > w + 50 || y < -20 || y > h + 20) { lbl.style.opacity = "0"; continue; }
    // collision: push up (labels are two lines tall — name + relationship)
    let tries = 0;
    const bw = 118, bh = 31;
    while (tries < 8 && placed.some(r => Math.abs(r.x - x) < bw && Math.abs(r.y - y) < bh)) {
      y -= bh; tries++;
    }
    if (tries >= 8) { lbl.style.opacity = "0"; lbl.style.pointerEvents = "none"; continue; }
    placed.push({ x, y });
    lbl.style.opacity = job.dimmed ? "0.35" : "1";
    lbl.style.pointerEvents = "auto";
    lbl.style.left = x + "px";
    lbl.style.top = y + "px";
    lbl.classList.toggle("focused", job.focus);
    const ageEl = lbl.querySelector(".age");
    if (job.model.bornKnown) {
      ageEl.textContent = Math.max(0, Math.floor(state.t - job.model.birth.t));
    } else ageEl.textContent = "";
  }
  for (const [id, lbl] of Object.entries(labelPool)) {
    if (!seenIds.has(id)) { lbl.style.opacity = "0"; lbl.style.pointerEvents = "none"; }
  }

  // ---- place badges: regional icon chips at recently fired events ----
  {
    const active = [];
    for (const e of events) {
      if (!e.placeRec) continue;
      const phase = (state.t - e.t) / BADGE_DUR;
      if (phase >= 0 && phase < 1) active.push(e);
    }
    const show = active.slice(-BADGE_POOL); // most recent events win the pool
    for (let i = 0; i < BADGE_POOL; i++) {
      const badge = placeBadges[i], e = show[i];
      if (!e) { badge.el.style.opacity = "0"; continue; }
      tmpV.copy(e.placeRec.vec).multiplyScalar(1.01);
      const facing = tmpV.dot(camPos) > tmpV.lengthSq() * 0.92;
      if (!facing) { badge.el.style.opacity = "0"; continue; }
      tmpV.project(camera);
      const x = (tmpV.x + 1) / 2 * w, y = (1 - tmpV.y) / 2 * h + 28; // chip sits under the event point
      if (x < -40 || x > w + 40 || y < -40 || y > h + 40) { badge.el.style.opacity = "0"; continue; }
      if (badge.eventIndex !== e.index) {
        badge.eventIndex = e.index;
        badge.el.innerHTML = window.PLACE_ICONS.svg(window.PLACE_ICONS.keyFor(e.placeRec.name));
      }
      const phase = (state.t - e.t) / BADGE_DUR;
      badge.el.style.opacity = String(clamp(Math.min(phase / 0.12, (1 - phase) / 0.25), 0, 1));
      badge.el.style.left = x + "px";
      badge.el.style.top = y + "px";
    }
  }

  // ---- arcs ----
  for (const a of arcs) {
    const tr = a.tr;
    if (state.t <= tr.t0) { a.mat.opacity = 0; continue; }
    const focusOwned = state.focusId && a.ownerModels.some(m => m.id === state.focusId);
    const dimmed = state.focusId && !focusOwned;
    if (state.t >= tr.t1) {
      const since = state.t - tr.t1;
      const rest = tr.inferred ? 0.15 : 0.38;
      a.mat.opacity = (dimmed ? 0.06 : Math.max(rest, 0.85 - since * 0.5)) * (focusOwned ? 2.4 : 1);
      a.mat.opacity = Math.min(a.mat.opacity, 0.95);
      a.line.geometry.setDrawRange(0, ARC_SEGS + 1);
    } else {
      const f = (state.t - tr.t0) / (tr.t1 - tr.t0);
      a.line.geometry.setDrawRange(0, Math.max(2, Math.floor(f * ARC_SEGS) + 1));
      a.mat.opacity = dimmed ? 0.12 : 0.95;
    }
  }

  // ---- event FX: per-kind animations, pure functions of time ----
  fxBegin(now);
  for (const e of events) {
    switch (e.kind) {
      case "birth": drawBirthFX(e); break;
      case "record": drawRecordFX(e); break;
      case "marriage": drawMarriageFX(e); break;
      case "divorce": drawDivorceFX(e); break;
      case "death": drawDeathFX(e); break;
      case "migration": drawMigrationFX(e); break;
      case "inferred": drawInferredFX(e); break;
    }
  }
  fxEnd();

  // ---- HUD ----
  const yr = Math.floor(state.t);
  yrEl.textContent = yr;
  const mIdx = clamp(Math.floor((state.t - yr) * 12), 0, 11);
  seasonEl.textContent = MONTHS[mIdx];
  aliveEl.innerHTML = aliveCount ? "<b>" + aliveCount + "</b> in the story" : "";
  nowLabel.textContent = Math.floor(START) + " – " + Math.floor(END);
  scrubHandle.style.left = ((state.t - START) / (END - START) * scrubW) + "px";

  // ---- throttled panels ----
  if (now - lastPanelUpdate > 260) {
    lastPanelUpdate = now;
    updateFeed(now);
    if (!castEl.classList.contains("hidden")) updateCast();
  }

  renderer.render(scene, camera);
}

function updateFeed(now) {
  let current = null;
  for (const e of events) {
    const past = e.t <= state.t;
    e.el.classList.toggle("past", past);
    const isCurrent = past && state.t - e.t < 2.2;
    if (isCurrent) current = e;
  }
  for (const e of events) e.el.classList.toggle("current", false);
  if (current) {
    current.el.classList.add("current");
    if (state.playing && now - feedUserScrollAt > 2600 && !feedEl.classList.contains("hidden")) {
      const top = current.el.offsetTop - feedList.clientHeight * 0.4;
      feedList.scrollTo({ top, behavior: "smooth" });
    }
  }
}

function updateCast() {
  castYear.textContent = Math.floor(state.t);
  const groups = new Map();
  for (const model of Object.values(persons)) {
    if (!model.visible) continue;
    if (state.t < model.appearT || state.t > model.endT) continue;
    if (model.deathT != null && state.t >= model.deathT) continue;
    const pos = personAt(model, state.t);
    const place = pos.moving
      ? "En route to " + shortPlace(pos.tr.toRec.name)
      : (pos.placeRec ? pos.placeRec.name : "Location unknown");
    if (!groups.has(place)) groups.set(place, []);
    groups.get(place).push({ model, moving: pos.moving });
  }
  const parts = [];
  for (const [place, list] of [...groups.entries()].sort((a, b) => b[1].length - a[1].length)) {
    parts.push('<div class="cast-place">' + esc(place) + "</div>");
    for (const { model, moving } of list.sort((a, b) => a.model.appearT - b.model.appearT)) {
      const age = model.bornKnown ? Math.max(0, Math.floor(state.t - model.birth.t)) : "";
      const rel = relCache.get(model.id);
      parts.push('<div class="cast-person' + (moving ? " moving" : "") +
        (state.focusId === model.id ? " focused" : "") + '" data-id="' + esc(model.id) + '"' +
        (rel ? ' title="' + esc(cap(rel)) + '"' : "") + ">" +
        '<span class="dot" style="background:' + model.color + '"></span>' +
        esc(displayName(model.p)) +
        '<span class="age">' + age + "</span></div>");
    }
  }
  castList.innerHTML = parts.join("");
  for (const el of castList.querySelectorAll(".cast-person")) {
    el.addEventListener("click", () => {
      const id = el.dataset.id;
      setFocus(id);
      const pos = personAt(persons[id], state.t);
      if (pos.vec) aimAtVec(pos.vec, 2.1);
    });
  }
}

// resize
function applySizes() {
  const s = pointScale();
  for (const u of sizeUniforms) u.value = s;
}
function resizeJourneyRenderer() {
  const viewport = journeyViewport();
  camera.aspect = viewport.width / viewport.height;
  camera.updateProjectionMatrix();
  renderer.setSize(viewport.width, viewport.height);
  applySizes();
  drawScrubber();
}
window.addEventListener("resize", resizeJourneyRenderer);
const journeyResizeObserver = typeof ResizeObserver === "function" ? new ResizeObserver(resizeJourneyRenderer) : null;
journeyResizeObserver?.observe(stage);
applySizes();

// ------------------------------------------------------------
// 11. VIEWER — whose story is this? (shareable via ?viewer=)
// ------------------------------------------------------------
function setViewer(id) {
  viewerId = P[id] ? id : DATA.meta.homePerson;
  relCache.clear();
  for (const pid of Object.keys(P)) relCache.set(pid, relDescriptor(viewerId, pid));
  for (const e of events) { composeEventTexts(e); renderFeedItem(e); }
  for (const [pid, lbl] of Object.entries(labelPool)) updateLabelRel(pid, lbl);
  renderLegendLines();
  $("btn-viewer").textContent = "You: " + (P[viewerId].name.first || displayName(P[viewerId]));
  try { localStorage.setItem("journey-viewer", viewerId); } catch (_) { /* private mode */ }
  try {
    const url = new URL(location.href);
    url.searchParams.set("viewer", viewerId);
    url.searchParams.set("person", viewerId);
    history.replaceState(null, "", url);
  } catch (_) { /* file:// quirks */ }
  const shellContext = { id: viewerId, name: fullName(P[viewerId]) };
  window.MyFamilyTreeShell?.setSelectedPerson?.(shellContext, { source: "journey-viewer" });
  document.dispatchEvent(new CustomEvent("mft:page-context", {
    detail: { personId: shellContext.id, personName: shellContext.name, viewerId },
  }));
  if (state.focusId) setFocus(state.focusId);
}
{
  const sel = $("viewer-select");
  const home = DATA.meta.homePerson;
  const opts = Object.values(P)
    .map(p => ({
      id: p.id, name: fullName(p),
      by: p.birth && p.birth.date ? String(p.birth.date).match(/\d{4}/) : null,
    }))
    .sort((a, b) => (a.id === home ? -1 : b.id === home ? 1 : a.name.localeCompare(b.name)));
  sel.innerHTML = opts
    .map(o => '<option value="' + esc(o.id) + '">' + esc(o.name) + (o.by ? " · b. " + o.by[0] : "") + "</option>")
    .join("");
  sel.addEventListener("change", () => setViewer(sel.value));

  let saved = null;
  try { saved = localStorage.getItem("journey-viewer"); } catch (_) { /* private mode */ }
  const routeParams = new URLSearchParams(location.search);
  const fromUrl = routeParams.get("viewer") || routeParams.get("person");
  setViewer(fromUrl || saved || home);
  sel.value = viewerId;
}

// initial camera: aim at Hawke's Bay
aimAtVec(latLonToVec(-39.5, 176.8), 3.1);
cam.theta = cam.tTheta; cam.phi = cam.tPhi; cam.dist = 3.4;

// console debugging hook
window.__J = { scene, camera, persons, events, state, personAt, arcs, pulses, aimAtVec, latLonToVec, jumpTo };

requestAnimationFrame(frame);
}
})();
