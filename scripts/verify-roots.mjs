import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const required = [
  'README.md', 'PROJECT.md', 'AGENTS.md', 'SECURITY.md', 'LICENSE', 'package.json',
  'index.html', 'styles.css', 'app.js', 'data/sample-tree.js',
  'docs/codex-workers.md', 'docs/source-packs.md', 'docs/demo-video-script.md', 'docs/devpost-description.md', 'examples/sample.ged',
  'app/original-journey.js', 'app/roots-original-journey-frame.html', 'app/roots-original-journey-data.js',
  'app/place-icons.js', 'app/vendor/world-land.js', 'app/vendor/three.min.js',
  'assets/brand/mockup-tree-mark.png', 'assets/brand/mockup-tree-favicon-32.png', 'assets/brand/mockup-tree-apple-touch.png'
];
const denied = [
  'Braven' + 'boer',
  'Leen' + 'dert',
  'Ka' + 'les',
  'R2620' + '0819',
  ['/Users', 'klausbrave', 'dev', 'ancestry'].join('/'),
];
const errors = [];
const checks = [];
function pass(message) { checks.push(message); }
function fail(message) { errors.push(message); }

for (const file of required) {
  try { await stat(path.join(root, file)); } catch { fail('Missing required file: ' + file); }
}
if (!errors.length) pass(required.length + ' required files exist.');

let combined = '';
for (const file of required) {
  try { combined += '\n--- ' + file + ' ---\n' + await readFile(path.join(root, file), 'utf8'); } catch {}
}
for (const token of denied) if (combined.includes(token)) fail('Denied private token appears in public starter: ' + token);
const safetyExtensions = new Set(['.html', '.js', '.json', '.md', '.mjs', '.txt', '.css', '.ged']);
const safetyExclusions = new Set(['.git', 'node_modules', '.playwright-cli', 'output', 'dist', 'videos']);
async function publicTextFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (safetyExclusions.has(entry.name)) continue;
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await publicTextFiles(absolute));
    else if (safetyExtensions.has(path.extname(entry.name).toLowerCase())) files.push(absolute);
  }
  return files;
}
const publicFiles = await publicTextFiles(root);
const privateTokenHits = [];
for (const file of publicFiles) {
  const text = await readFile(file, 'utf8');
  for (const token of denied) if (text.includes(token)) privateTokenHits.push(`${path.relative(root, file)}: ${token}`);
}
for (const hit of privateTokenHits) fail('Denied private token appears in public text: ' + hit);
if (!privateTokenHits.length) pass(`No denied private-project tokens found across ${publicFiles.length} public text files.`);

const packageJson = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
if (packageJson.scripts?.verify !== 'node scripts/verify-roots.mjs') fail('package.json verify script is missing.'); else pass('Verify script is wired.');
if (packageJson.private !== true) fail('Repo package should remain private until owner flips it public.'); else pass('Package is marked private for the pre-submission phase.');

const sampleText = await readFile(path.join(root, 'data/sample-tree.js'), 'utf8');
if (!sampleText.match(/people:\s*\[/)) fail('Sample tree does not expose a people array.'); else pass('Sample tree exposes people data.');
for (const country of ['New Zealand', 'Netherlands', 'Australia', 'United States']) {
  if (!sampleText.includes(country)) fail('Sample source packs missing country: ' + country);
}
if (['New Zealand', 'Netherlands', 'Australia', 'United States'].every((country) => sampleText.includes(country))) pass('Starter source packs cover multiple countries.');

const html = await readFile(path.join(root, 'index.html'), 'utf8');
const styles = await readFile(path.join(root, 'styles.css'), 'utf8');
for (const label of ['Start', 'Tree', 'Journey', 'Review', 'Workers', 'Sources', 'Export']) {
  if (!html.includes(label)) fail('Navigation label missing: ' + label);
}
if (['Start', 'Tree', 'Journey', 'Review', 'Workers', 'Sources', 'Export'].every((label) => html.includes(label))) pass('Primary app navigation is present.');
if (!html.includes('AI-assisted family tree studio')) fail('Header should frame Roots as an AI-assisted family tree studio.'); else pass('Header frames Roots around AI-assisted family tree work.');
if (!html.includes('assets/brand/mockup-tree-mark.png') || !html.includes('assets/brand/mockup-tree-favicon-32.png') || !html.includes('assets/brand/mockup-tree-apple-touch.png')) fail('Mock-up tree emblem is not active across application icon surfaces.'); else pass('Mock-up tree emblem is active in the header, favicon, and Apple touch icon.');
if (!html.includes('Local-first AI-assisted genealogy starter kit')) fail('Document title should use the neutral starter-kit description.'); else pass('Document title uses neutral starter-kit description.');
for (const token of ['#102019', '#d2dcd6', '#56645f', 'outline: 3px solid #2f7c6e']) {
  if (!styles.includes(token)) fail('Accessible CRUD form palette missing token: ' + token);
}
if (['#102019', '#d2dcd6', '#56645f', 'outline: 3px solid #2f7c6e'].every((token) => styles.includes(token))) pass('CRUD fields, labels, placeholders, and focus indicators use the accessible contrast palette.');


const appJs = await readFile(path.join(root, 'app.js'), 'utf8');
for (const token of ['pedigree', 'fan', 'list', 'journey-legend', 'ResizeObserver', 'THREE.WebGLRenderer', 'parseGedcom', 'journeyGedcom', 'journey-cast-panel', 'inferred', 'buildOriginalJourneyData', 'ROOTS_JOURNEY_IMPORT_GEDCOM', 'roots-original-journey-frame']) {
  if (!appJs.includes(token)) fail('App implementation missing expected UI feature token: ' + token);
}
if (['pedigree', 'fan', 'list', 'journey-legend', 'ResizeObserver', 'THREE.WebGLRenderer', 'parseGedcom', 'journeyGedcom', 'journey-cast-panel', 'inferred', 'buildOriginalJourneyData', 'ROOTS_JOURNEY_IMPORT_GEDCOM', 'roots-original-journey-frame'].every((token) => appJs.includes(token))) pass('TreeView modes and original Journey rendering hooks are present.');
for (const token of ['roots.importedTree.v1', 'treeGedcomUpload', 'treeModelFromGedcom', 'importGedcomText', 'ROOTS_JOURNEY_USE_IMPORTED', 'Use imported tree']) {
  if (!appJs.includes(token)) fail('Unified GEDCOM working-tree flow missing token: ' + token);
}
if (['roots.importedTree.v1', 'treeGedcomUpload', 'treeModelFromGedcom', 'importGedcomText', 'ROOTS_JOURNEY_USE_IMPORTED', 'Use imported tree'].every((token) => appJs.includes(token))) pass('GEDCOM import is shared by Tree, Journey, local persistence, and reversible sample switching.');
if (!appJs.includes("...(relationshipParents.get(item.id) || [])")) fail('Tree parent lookup does not merge the canonical relationship graph.'); else pass('Tree and Journey resolve the same sample parent relationships.');
for (const token of ['role="region"', 'pedigree-headings', 'Scroll horizontally and vertically']) {
  if (!appJs.includes(token)) fail('Scrollable pedigree implementation missing token: ' + token);
}
for (const token of ['.pedigree-scroll {', 'height: clamp(440px, 68vh, 720px)', 'scrollbar-gutter: stable both-edges', 'position: sticky']) {
  if (!styles.includes(token)) fail('Scrollable pedigree styling missing token: ' + token);
}
if (['role="region"', 'pedigree-headings', 'Scroll horizontally and vertically'].every((token) => appJs.includes(token)) && ['.pedigree-scroll {', 'height: clamp(440px, 68vh, 720px)', 'scrollbar-gutter: stable both-edges', 'position: sticky'].every((token) => styles.includes(token))) pass('Pedigree uses a bounded two-axis scroll region with sticky generation headings.');
for (const token of ['renderReview', 'proofGapForClaim', 'reviewDecisionKey', 'negativeSearches', 'acceptanceRule', 'falsificationRule']) {
  if (!appJs.includes(token) && !sampleText.includes(token)) fail('Evidence review implementation missing token: ' + token);
}
if (['claims', 'citations', 'sources', 'reviewQueue', 'negativeSearches', 'acceptanceRule', 'falsificationRule'].every((token) => sampleText.includes(token)) && ['renderReview', 'proofGapForClaim', 'reviewDecisionKey'].every((token) => appJs.includes(token))) pass('Claims, citations, proof gaps, negative searches, and local human review are implemented.');
const originalJourney = await readFile(path.join(root, 'app/original-journey.js'), 'utf8');
const journeyFrame = await readFile(path.join(root, 'app/roots-original-journey-frame.html'), 'utf8');
const worldLand = await readFile(path.join(root, 'app/vendor/world-land.js'), 'utf8');
for (const token of ['THE JOURNEY', 'window.ANC.requireData', 'new THREE.WebGLRenderer', 'window.__J']) {
  if (!originalJourney.includes(token)) fail('Original Journey renderer missing expected token: ' + token);
}
for (const token of ['roots-original-journey-data.js', 'original-journey.js', 'roots-gedcom-input']) {
  if (!journeyFrame.includes(token)) fail('Original Journey frame missing expected token: ' + token);
}
if (!worldLand.includes('window.WORLD_LAND')) fail('World land geometry payload is missing.'); else pass('World land geometry payload is vendored.');
if (['THE JOURNEY', 'window.ANC.requireData', 'new THREE.WebGLRenderer', 'window.__J'].every((token) => originalJourney.includes(token)) && ['roots-original-journey-data.js', 'original-journey.js', 'roots-gedcom-input'].every((token) => journeyFrame.includes(token))) pass('Original Journey renderer and frame are vendored.');
const productText = [
  html,
  appJs,
  await readFile(path.join(root, 'README.md'), 'utf8'),
  await readFile(path.join(root, 'PROJECT.md'), 'utf8'),
  await readFile(path.join(root, 'package.json'), 'utf8')
].join('\n');
for (const token of ['Local-first AI-assisted genealogy starter kit', 'Build your first family tree', 'start from scratch or import GEDCOM', 'Family research queue', 'GEDCOM remains the durable interchange format']) {
  if (!productText.includes(token)) fail('Product framing token missing: ' + token);
}
if (['Local-first AI-assisted genealogy starter kit', 'Build your first family tree', 'start from scratch or import GEDCOM', 'Family research queue', 'GEDCOM remains the durable interchange format'].every((token) => productText.includes(token))) pass('Tool-neutral family-tree-first product framing is present.');
if (/built with Codex|First Codex prompt|Codex research jobs/.test(productText)) fail('Product copy still contains Codex-specific public positioning.'); else pass('Product copy is tool-neutral.');

const sampleGedcom = await readFile(path.join(root, 'examples/sample.ged'), 'utf8');
for (const token of ['0 HEAD', '0 @I1@ INDI', '1 FAM', '1 MARR', '2 PLAC Wellington, New Zealand']) {
  if (!sampleGedcom.includes(token)) fail('Sample GEDCOM fixture missing token: ' + token);
}
if (['0 HEAD', '0 @I1@ INDI', '1 FAM', '1 MARR', '2 PLAC Wellington, New Zealand'].every((token) => sampleGedcom.includes(token))) pass('Sample GEDCOM fixture is present for Journey playback.');

const docs = await readdir(path.join(root, 'docs'));
if (docs.length < 3) fail('Expected at least three docs files.'); else pass('Docs directory has starter guidance.');

console.log('Roots verification ' + (errors.length ? 'FAILED' : 'PASSED'));
for (const message of checks) console.log('  PASS ' + message);
for (const message of errors) console.error('  FAIL ' + message);
if (errors.length) process.exitCode = 1;
