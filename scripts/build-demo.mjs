import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const output = path.join(root, 'dist');
const publicFiles = [
  'index.html',
  'styles.css',
  'app.js',
  'data/sample-tree.js',
  'app/original-journey.js',
  'app/roots-original-journey-frame.html',
  'app/roots-original-journey-data.js',
  'app/place-icons.js',
  'app/vendor/world-land.js',
  'app/vendor/three.min.js',
  'assets/brand/mockup-tree-mark.png',
  'assets/brand/mockup-tree-favicon-32.png',
  'assets/brand/mockup-tree-apple-touch.png',
];
const deniedTokens = [
  'Braven' + 'boer',
  'Leen' + 'dert',
  'Ka' + 'les',
  'R2620' + '0819',
];

await rm(output, { recursive: true, force: true });

for (const file of publicFiles) {
  const source = path.join(root, file);
  const destination = path.join(output, file);
  await mkdir(path.dirname(destination), { recursive: true });
  await cp(source, destination);
}

const textFiles = publicFiles.filter((file) => /\.(?:css|html|js)$/.test(file));
for (const file of textFiles) {
  const text = (await readFile(path.join(output, file), 'utf8')).toLowerCase();
  for (const token of deniedTokens) {
    if (text.includes(token.toLowerCase())) throw new Error(`Private token found in demo artifact: ${file}`);
  }
}

await writeFile(path.join(output, 'robots.txt'), 'User-agent: *\nAllow: /\n', 'utf8');
console.log(`Built privacy-scoped Roots demo with ${publicFiles.length + 1} public files.`);
