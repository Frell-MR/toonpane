// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frell-MR and contributors
// Cartoon outline around the main figures.
// No page access (DOM), so it also runs in Node.js for the tests.
(() => {
  'use strict';
  const { distance, maskOf, regions, filled } = Core;

  /* Strengthens the outline of every main figure, growing outwards only, so the areas inside keep their size.
   Changes m and returns notes for the user. */
  function addOutline(m, w, h, o, ppm) {
    const n = w * h,
      notes = [],
      line = o.minLine * ppm,
      extra = o.outlineExtra * ppm;
    const figure = filled(m, w, h, o.closeGaps * ppm);
    let main = figure;
    if (o.keepThin) {
      const inside = distance(m, w, h, 0),
        widths = [];
      for (let p = w + 1; p < n - w - 1; p++)
        if (
          m[p] &&
          inside[p] >= inside[p - 1] &&
          inside[p] >= inside[p + 1] &&
          inside[p] >= inside[p - w] &&
          inside[p] >= inside[p + w]
        )
          widths.push(2 * Math.sqrt(inside[p]) - 1);
      if (!widths.length) return notes;
      widths.sort((a, b) => a - b);
      const stroke = Math.max(line, widths[widths.length >> 1]);
      // Morphological opening with a bit more than half a stroke removes loose strokes from the figure
      const r = Math.max(0.6 * stroke + 0.25 * ppm, 0.008 * o.size * ppm),
        depth = distance(figure, w, h, 0),
        toDeep = distance(
          maskOf(n, i => depth[i] > r * r),
          w,
          h,
          1,
        );
      const k = regions(
          maskOf(n, i => figure[i] && toDeep[i] <= r * r),
          w,
          h,
        ),
        total = k.list.reduce((s, g) => s + (g ? g.n : 0), 0);
      main = maskOf(n, i => k.id[i] && k.list[k.id[i]].n >= (o.detailSize / 100) * total);
    }
    const wide = filled(m, w, h, Math.max(6, 2 * o.closeGaps) * ppm);
    let area = 0,
      added = 0;
    for (let i = 0; i < n; i++) {
      area += main[i];
      added += wide[i] && !figure[i];
    }
    if (added > 0.15 * Math.max(area, 1) && added > 25 * ppm * ppm)
      notes.push(
        `The outer line has a gap wider than ${o.closeGaps} mm, so the outline does not run all the way around. Raise “Close gaps up to” to bridge it.`,
      );
    else if (!area) notes.push('No closed figure found, so no outline was added.');
    if (!area) return notes;
    const out = distance(main, w, h, 1),
      inn = distance(main, w, h, 0);
    const band = maskOf(n, i => (main[i] ? inn[i] <= line * line : out[i] <= extra * extra));
    for (let i = 0; i < n; i++) if (band[i]) m[i] = 1;
    if (o.fillNarrow > 0) {
      // only gaps next to the outline, so eyes and highlights stay open
      const s = (o.fillNarrow / 2) * ppm,
        free = distance(m, w, h, 1),
        toFree = distance(
          maskOf(n, i => free[i] > s * s),
          w,
          h,
          1,
        );
      const narrow = regions(
          maskOf(n, i => !m[i] && toFree[i] > s * s),
          w,
          h,
        ),
        hit = new Set();
      for (let p = w; p < n - w; p++)
        if (narrow.id[p] && (band[p - 1] || band[p + 1] || band[p - w] || band[p + w])) hit.add(narrow.id[p]);
      for (let i = 0; i < n; i++) if (hit.has(narrow.id[i]) && narrow.list[narrow.id[i]].n > ppm * ppm) m[i] = 1;
    }
    return notes;
  }

  Object.assign(Core, { addOutline });
})();
