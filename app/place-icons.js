// ============================================================
// PLACE ICONS — regional iconography for the Journey.
// Maps a place name to a small monoline SVG badge so the viewer
// instantly knows WHERE an event is happening: a windmill for
// Rotterdam/Haarlem, an apple for Hawke's Bay (the fruit bowl of
// New Zealand), a silver-fern frond for NZ generally, and so on.
//
// Self-contained, no dependencies. Exposes window.PLACE_ICONS:
//   keyFor(placeName)          -> icon key ("windmill", "fruit", …) or null
//   svg(key)                   -> inline <svg> string (currentColor stroke)
//   iconFor(placeName, cls)    -> '<span class="picon …"><svg…></span>' or ""
//
// All icons share one style: 24×24 viewBox, 1.5 stroke, round
// caps/joins, stroke: currentColor — so they tint via CSS.
// ============================================================
(function () {
"use strict";

const SVG_OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"' +
  ' stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"' +
  ' aria-hidden="true" focusable="false">';

// repeat a single <path …/> rotated around (cx,cy) — petals, sails, rays
function rosette(path, count, stepDeg, cx, cy) {
  let s = path;
  for (let i = 1; i < count; i++) {
    s += path.replace("/>", ' transform="rotate(' + (i * stepDeg) + " " + cx + " " + cy + ')"/>');
  }
  return s;
}
// small filled 4-point star (flag-style) centred on (x,y)
function star4(x, y, r) {
  const d = +(r * 0.32).toFixed(2);
  const pt = (px, py) => +(px).toFixed(2) + " " + +(py).toFixed(2);
  return '<path d="M' + pt(x, y - r) + "L" + pt(x + d, y - d) + "L" + pt(x + r, y) +
    "L" + pt(x + d, y + d) + "L" + pt(x, y + r) + "L" + pt(x - d, y + d) +
    "L" + pt(x - r, y) + "L" + pt(x - d, y - d) + 'Z"/>';
}

const ICONS = {
  // Netherlands — smock windmill with crossed sails
  windmill:
    '<path d="M9.7 12.5 8.3 21h7.4l-1.4-8.5"/>' +
    '<path d="M12 10 6.9 4.9m5.1 5.1 5.1-5.1M12 10l-5.1 5.1M12 10l5.1 5.1"/>' +
    '<circle cx="12" cy="10" r="1.1"/>' +
    '<path d="M11.2 21v-2.2a.8.8 0 0 1 1.6 0V21"/>',

  // Hawke's Bay — apple with stem and leaf (the fruit bowl of NZ)
  fruit:
    '<path d="M12 8.2C9.2 6 5.8 7.6 5.6 11c-.2 3.8 2.8 8.6 6.4 8.6s6.6-4.8 6.4-8.6C18.2 7.6 14.8 6 12 8.2z"/>' +
    '<path d="M12 8.2c0-1.6.6-2.8 1.8-3.7"/>' +
    '<path d="M13.6 6.3c1.3-1.8 3.4-2 4.4-1.3-.5 1.8-2.6 2.7-4.4 1.3z"/>',

  // New Zealand generic — silver-fern frond curling into a koru
  fern:
    '<path d="M7 20.6C8.6 14.7 11.6 9.6 16.6 6.4c1.8-1.1 3 .2 2.2 1.4-.6.9-1.9.5-1.8-.5"/>' +
    '<path d="M8 17.4l-2.5-1.1m3.9-1.9L7 13.1m4-1.4L8.9 10.1m4.1-.8-1.9-1.8m4.1-.2-1.6-1.9"/>',

  // Ireland — shamrock
  shamrock:
    '<circle cx="12" cy="7.7" r="3.1"/><circle cx="8.2" cy="13.1" r="3.1"/>' +
    '<circle cx="15.8" cy="13.1" r="3.1"/>' +
    '<path d="M12 13.4c.3 2.7-.1 5-1.3 7"/>',

  // Wales — daffodil head (six petals around the trumpet)
  daffodil:
    '<circle cx="12" cy="10" r="2.6"/>' +
    rosette('<path d="M12 7.4C10.9 5.9 11.1 3.6 12 2.6c.9 1 1.1 3.3 0 4.8z"/>', 6, 60, 12, 10),

  // England — Tudor rose (five outer petals, double heart)
  "tudor-rose":
    rosette('<path d="M9.8 7C9.9 4.4 14.1 4.4 14.2 7"/>', 5, 72, 12, 12) +
    '<circle cx="12" cy="12" r="5.2"/><circle cx="12" cy="12" r="1.7"/>',

  // Scotland — thistle
  thistle:
    '<path d="M12 4.2v3.4M9 5.3l1.4 2.7M15 5.3l-1.4 2.7"/>' +
    '<path d="M12 7.8c2.6 0 3.9 1.8 3.5 4-.3 2-1.7 3.5-3.5 3.5s-3.2-1.5-3.5-3.5c-.4-2.2.9-4 3.5-4z"/>' +
    '<path d="M10.1 9.5l3.8 3.4M13.9 9.5l-3.8 3.4"/>' +
    '<path d="M12 15.3V21m0-2.8c-1.7 0-3-.9-3.6-2.3M12 18.2c1.7 0 3-.9 3.6-2.3"/>',

  // Tasmania / Hobart — colonial-era tall ship
  ship:
    '<path d="M4.6 15.6h14.8l-1.9 3.6H6.5z"/>' +
    '<path d="M9.4 15.6V4.8M15.2 15.6V7"/>' +
    '<path d="M9.4 5.4 5.6 12.6h3.8zM9.4 5.4l3.9 7.2H9.4zM15.2 7.6l3.1 5h-3.1z"/>',

  // Melbourne / Victoria — Southern Cross
  "southern-cross":
    '<g fill="currentColor" stroke="none">' +
    star4(12, 4, 2.5) + star4(5.6, 10.8, 2.5) + star4(18.4, 8.8, 2.5) +
    star4(12, 20, 2.5) + star4(14.7, 13.6, 1.6) +
    "</g>",

  // fallback — compass rose
  compass:
    '<circle cx="12" cy="12" r="8.2"/>' +
    '<path d="M12 5.8l1.7 4.5 4.5 1.7-4.5 1.7-1.7 4.5-1.7-4.5-4.5-1.7 4.5-1.7z"/>' +
    '<circle cx="12" cy="12" r=".9" fill="currentColor" stroke="none"/>',
};

const TITLES = {
  windmill: "The Netherlands",
  fruit: "Hawke\u2019s Bay \u2014 the fruit bowl of New Zealand",
  fern: "New Zealand",
  shamrock: "Ireland",
  daffodil: "Wales",
  "tudor-rose": "England",
  thistle: "Scotland",
  ship: "Tasmania",
  "southern-cross": "Victoria, Australia",
  compass: "",
};

// First match wins, so specific regions sit above their country:
// Hawke's Bay before "new zealand", Hobart/Tasmania before "australia".
const RULES = [
  ["fruit", /hawke'?s\s*bay|napier|hastings|havelock|taradale|te aute|greenmeadows|clive|waipawa|waipukurau/],
  ["windmill", /rotterdam|haarlem|netherlands|holland|amsterdam|dutch/],
  ["fern", /new zealand|aotearoa/],
  ["shamrock", /ireland|co\.?\s*clare|dublin/],
  ["daffodil", /wales|monmouth|welsh/],
  ["thistle", /scotland|scottish/],
  ["tudor-rose", /england|london/],
  ["ship", /hobart|tasmania|van diemen/],
  ["southern-cross", /melbourne|victoria|australia/],
];

function keyFor(placeName) {
  const s = String(placeName || "").toLowerCase();
  if (!s) return null;
  for (const [key, re] of RULES) if (re.test(s)) return key;
  return "compass";
}

function svg(key) {
  return ICONS[key] ? SVG_OPEN + ICONS[key] + "</svg>" : "";
}

function iconFor(placeName, cls) {
  const key = keyFor(placeName);
  if (!key || !ICONS[key]) return "";
  const title = TITLES[key];
  return '<span class="picon' + (cls ? " " + cls : "") + '" data-icon="' + key + '"' +
    (title ? ' title="' + title + '"' : "") + ">" + svg(key) + "</span>";
}

window.PLACE_ICONS = { keyFor, svg, iconFor };
})();
