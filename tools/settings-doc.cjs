// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frank Beutell
// node tools/settings-doc.cjs - writes docs/settings.md from js/options.js, so the list never goes out of date
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const root = path.join(__dirname, '..');

function settingsDoc() {
  if (!globalThis.OPTIONS) vm.runInThisContext(fs.readFileSync(path.join(root, 'js/options.js'), 'utf8'));
  const AUTO = {
    sensitivity: 'automatic',
    outlineExtra: 'automatic',
    magnetCount: 'automatic',
    size: 'automatic',
    ignoreFills: 'automatic',
    invert: 'automatic',
    ...Object.fromEntries([3, 4, 5, 6, 7, 8].map(n => ['color' + n, 'automatic'])),
  };
  const start = i =>
    AUTO[i.id] ||
    (i.type === 'check'
      ? i.value
        ? 'on'
        : 'off'
      : i.type === 'choice'
        ? i.choices.find(c => c[0] === i.value)[1]
        : i.show
          ? i.show(i.value, {})
          : i.value + (i.unit || (/Layers$/.test(i.id) ? ' layers' : '')));
  const range = i =>
    i.type === 'range'
      ? `${i.show ? i.show(i.min, { shape: 'silhouette' }) : i.min} to ${i.max}${i.unit || (/Layers$/.test(i.id) ? ' layers' : '')}`
      : i.type === 'choice'
        ? i.choices.map(c => c[1]).join(', ')
        : i.type === 'select'
          ? i.choices.join(', ') + i.unit
          : i.type === 'check'
            ? 'on, off'
            : 'any color';
  return (
    [
      '# Settings',
      'Every setting, with the text of its tooltip. The app hides settings that have no effect at the moment.',
      '*This page is generated from `js/options.js`. Do not edit it by hand; run `node tools/settings-doc.cjs`.*',
      ...OPTIONS.flatMap(g => [
        `## ${g.group}`,
        ...g.items.map(i => `### ${i.label}\n\n${i.tip}\n\n- **Default:** ${start(i)}\n- **Values:** ${range(i)}`),
      ]),
    ].join('\n\n') + '\n'
  );
}

module.exports = { settingsDoc };
if (require.main === module) fs.writeFileSync(path.join(root, 'docs/settings.md'), settingsDoc());
