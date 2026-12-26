// Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
// Everything that can be copied on its own names its author: the documents, the code files, the
// screenshots, the PDF editions and the pages. LICENSE has the reference for any use.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const tracked = execFileSync('git', ['ls-files', '-z'], {cwd: root, encoding: 'utf8', maxBuffer: 1e8}).split('\0').filter(Boolean);
const bytes = path => readFileSync(root + path);
const text = path => bytes(path).toString('utf8');
const AUTHOR = 'Esad Kopru';
const ADDRESS = 'https://efkopru.github.io/geospatial-web-lab/';

// Work by others, and the few files that Rails or a tool writes the same way in every project.
const byOthers = path => path.startsWith('standalone/licenses/');
const framework = ['config.ru', 'Rakefile', 'bin/rails', 'config/boot.rb', 'config/environment.rb', 'config/puma.rb', 'app/models/application_record.rb', 'app/jobs/application_job.rb'];
const CODE = /(\.(rb|js|jsx|mjs|css|sh|py|conf|html)|Dockerfile|compose\.yaml)$/;

test('the terms give the reference', () => {
  for (const path of ['LICENSE', 'README.md', 'FEATURE_REPORT.md', 'standalone/THIRD_PARTY_NOTICES.md']) {
    assert.ok(text(path).replace(/\s+/g, ' ').includes(`${AUTHOR}, Geospatial Web Lab, 2026, ${ADDRESS}`), path);
  }
  assert.match(text('CITATION.cff'), /family-names: "Kopru"\s+given-names: "Esad"/);
});

test('every document names the author', () => {
  const missing = tracked.filter(path => path.endsWith('.md') && !byOthers(path) && !text(path).includes(AUTHOR));
  assert.deepEqual(missing, []);
});

test('every code file begins with the notice', () => {
  const missing = tracked.filter(path => CODE.test(path) && !byOthers(path) && !framework.some(name => path.endsWith(name)))
    .filter(path => !text(path).split('\n').slice(0, 6).join('\n').includes(`Copyright 2026 ${AUTHOR}`));
  assert.deepEqual(missing, []);
});

test('every screenshot, icon and PDF carries the author inside the file', () => {
  const missing = tracked.filter(path => /\.(png|jpe?g|svg|pdf)$/.test(path)).filter(path => !bytes(path).includes(AUTHOR));
  assert.deepEqual(missing, []);
});

test('both editions name the author in the footer and on the map', () => {
  for (const folder of ['shared', 'standalone/shared']) {
    assert.match(text(`${folder}/index.jsx`), /<footer className="app-footer">.*© 2026 <a href="https:\/\/www\.ekopru\.com\/" rel="author">Esad Kopru<\/a>/);
    assert.match(text(`${folder}/map.jsx`), /className="map-credit">App © 2026 Esad Kopru/);
  }
});
