// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frank Beutell
// Cartoon outline around the main figures, and closing gaps in the lines inside.
// No page access (DOM), so it also runs in Node.js for the tests.
(() => {
  'use strict';
  const { distance, maskOf, outside, regions, filled } = Core;

  /* Strengthens the outline of every main figure, growing outwards only, so the areas inside keep their size.
   Changes m and returns notes for the user. */
  function addOutline(m, w, h, o, ppm) {
    const n = w * h,
      notes = [],
      line = o.minLine * ppm,
      extra = o.outlineExtra * ppm;
    const figure = filled(m, w, h, o.closeGaps * ppm);
    let main = figure,
      thick = figure;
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
      main = thick = maskOf(n, i => k.id[i] && k.list[k.id[i]].n >= (o.detailSize / 100) * total);
      // Narrow parts that enclose an area, such as fingers, belong to the figure they are joined to; loose strokes do not
      const toArea = distance(
          maskOf(n, i => figure[i] && !m[i]),
          w,
          h,
          1,
        ),
        joined = regions(
          maskOf(n, i => main[i] || (figure[i] && toArea[i] <= (1.2 * stroke) ** 2)),
          w,
          h,
          main,
        );
      main = maskOf(n, i => joined.id[i] && joined.list[joined.id[i]].max);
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
    // Narrow parts get less extra width and nothing inside, otherwise fingers would grow into one black patch
    const out = distance(thick, w, h, 1),
      thin = distance(main, w, h, 1),
      inn = distance(main, w, h, 0),
      less = 0.4 * extra;
    const band = maskOf(n, i =>
      main[i] ? thick[i] && inn[i] <= line * line : out[i] <= extra * extra || thin[i] <= less * less,
    );
    for (let i = 0; i < n; i++) if (band[i]) m[i] = 1;
    if (o.fillNarrow > 0) {
      // only gaps next to the outline, so eyes and highlights stay open, and nothing inside narrow parts
      const s = (o.fillNarrow / 2) * ppm,
        free = distance(m, w, h, 1),
        toFree = distance(
          maskOf(n, i => free[i] > s * s),
          w,
          h,
          1,
        );
      const narrow = regions(
          maskOf(n, i => !m[i] && toFree[i] > s * s && (thick[i] || !main[i])),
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

  /* Closes gaps up to `gap` pixels in lines inside the figure with a line `width` pixels wide. A ball of that size is rolled
   through every area (trapped-ball segmentation); where it cannot pass, the area is split. Changes m.
   `color(i)`: color of a pixel. With it, a gap is closed only between clearly different colors. */
  function closeInside(m, w, h, gap, width, color) {
    const n = w * h,
      open = outside(m, w, h),
      near = distance(m, w, h, 1),
      r2 = (gap / 2) ** 2,
      { id, list } = regions(
        maskOf(n, i => !m[i] && !open[i] && near[i] > r2),
        w,
        h,
      ),
      queue = new Int32Array(n);
    let end = 0;
    for (let i = 0; i < n; i++)
      if (id[i]) {
        if (list[id[i]].n > gap * gap) queue[end++] = i;
        else id[i] = 0; // too small to become an area of its own
      }
    const means = list.map(() => [0, 0, 0, 0]),
      known = new Map();
    if (color)
      for (let a = 0; a < end; a++) {
        const t = means[id[queue[a]]],
          c = color(queue[a]);
        for (let k = 0; k < 3; k++) t[k] += c[k];
        t[3]++;
      }
    const divided = (a, b) => {
      if (!color) return true;
      const key = Math.min(a, b) * list.length + Math.max(a, b);
      if (!known.has(key)) {
        const [p, q] = [means[a], means[b]].map(t => t.slice(0, 3).map(v => v / t[3]));
        known.set(key, Core.unlike(p, q));
      }
      return known.get(key);
    };
    // Every part grows back to the lines; the new line is where two parts meet
    const seam = new Uint8Array(n);
    let found = false;
    for (let a = 0; a < end; a++) {
      const p = queue[a];
      for (const q of [p - 1, p + 1, p - w, p + w])
        if (!m[q] && !open[q]) {
          if (!id[q]) {
            id[q] = id[p];
            queue[end++] = q;
          } else if (id[q] !== id[p] && divided(id[p], id[q])) found = seam[p] = 1;
        }
    }
    if (!found) return;
    const to = distance(seam, w, h, 1),
      half = (width / 2) ** 2;
    for (let i = 0; i < n; i++) if (to[i] <= half && !open[i]) m[i] = 1;
  }

  Object.assign(Core, { addOutline, closeInside });
})();
