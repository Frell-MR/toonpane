// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frank Beutell
// Collects the files of the website in a folder and puts the imprint in. Usage: IMPRINT=... node tools/site.cjs <folder>
// Name and address come from the environment, so that they never become part of the repository.
'use strict';
const fs = require('fs'),
  path = require('path'),
  root = path.join(__dirname, '..');

const FILES = [
  'index.html',
  'imprint.html',
  'icon.svg',
  'style.css',
  'LICENSE.txt',
  'js',
  'fonts',
  'vendor',
  'docs/social.png',
];

const escape = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// One line each for name, street, city, country and e-mail address; more lines are optional
function imprint(page, text) {
  const lines = (text || '')
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean),
    isMail = l => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(l);
  if (lines.length < 4 || !lines.some(isMail))
    throw new Error('IMPRINT needs name, street, city and e-mail address, each on a line of its own.');
  const html = lines
      .map(l => (isMail(l) ? `<a href="mailto:${escape(l)}">${escape(l)}</a>` : escape(l)))
      .join('<br>\n'),
    parts = page.split(/<!-- IMPRINT[^>]*-->[\s\S]*?<!-- \/IMPRINT -->/);
  if (parts.length !== 2) throw new Error('imprint.html has no place for the imprint.');
  return parts.join(`<address>${html}</address>`);
}

function build(to, text) {
  const page = imprint(fs.readFileSync(path.join(root, 'imprint.html'), 'utf8'), text);
  for (const f of FILES) fs.cpSync(path.join(root, f), path.join(to, f), { recursive: true });
  fs.writeFileSync(path.join(to, 'imprint.html'), page);
}

module.exports = { imprint, build };
if (require.main === module) {
  try {
    if (!process.argv[2]) throw new Error('Usage: IMPRINT=... node tools/site.cjs <folder>');
    build(process.argv[2], process.env.IMPRINT);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
