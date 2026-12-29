// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frank Beutell
// Cutting out a figure in the source picture, before any lines are detected.
// No page access (DOM), so it also runs in Node.js for the tests.
(() => {
  'use strict';
  const { distance, maskOf, regions, findFigure } = Core;

  // Largest difference of the three color channels between pixel p and a color
  const far = (d, p, c) =>
    Math.max(Math.abs(d[4 * p] - c[0]), Math.abs(d[4 * p + 1] - c[1]), Math.abs(d[4 * p + 2] - c[2]));

  // Most common colors among the given pixels that together cover `share` of them, as [[r, g, b], ...]
  function commonColors({ data: d, gone }, pixels, tolerance, share) {
    if (gone) pixels = pixels.filter(p => !gone[p]);
    const groups = [],
      step = Math.max(1, Math.floor(pixels.length / 4000));
    let count = 0;
    for (let i = 0; i < pixels.length; i += step) {
      const p = pixels[i];
      let g = groups.find(v => far(d, p, v.c) <= Math.max(6, 0.7 * tolerance));
      count++;
      if (!g) groups.push((g = { c: [d[4 * p], d[4 * p + 1], d[4 * p + 2]], n: 0 }));
      g.n++;
    }
    groups.sort((a, b) => b.n - a.n);
    const out = [];
    let sum = 0;
    for (const g of groups) {
      if (sum >= share * count || out.length === 24) break;
      out.push(g.c);
      sum += g.n;
    }
    return out;
  }

  /* Spreads from the start pixels over everything that looks like one of the colors.
   Soft shading may drift further away, as long as neighboring pixels hardly differ.
   `gone` marks pixels that were cut away before; they always count as background. */
  function spread({ data: d, width: w, height: h, gone }, start, allowed, colors, tolerance) {
    const n = w * h,
      hit = new Uint8Array(n),
      st = new Int32Array(n);
    let e = 0;
    const off = p => {
      if (gone?.[p]) return 0;
      let m = 999;
      for (const c of colors) {
        const v = far(d, p, c);
        if (v < m) m = v;
      }
      return m;
    };
    for (const p of start)
      if (!hit[p] && allowed[p] && off(p) <= tolerance) {
        hit[p] = 1;
        st[e++] = p;
      }
    while (e) {
      const p = st[--e],
        x = p % w;
      for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q < 0 || q >= n || hit[q] || !allowed[q]) continue;
        const v = off(q);
        if (v <= tolerance || (v <= 2 * tolerance && far(d, q, [d[4 * p], d[4 * p + 1], d[4 * p + 2]]) <= 3)) {
          hit[q] = 1;
          st[e++] = q;
        }
      }
    }
    return hit;
  }

  /* Magic lasso: a rough loop shrinks onto what it encloses. The background is learned from the colors along the loop
   and removed from there inwards. If it has many colors, `findFigure` separates the two instead.
   Where nothing stands out from it, the loop itself is used. `all`: the loop is the whole picture.
   Returns { inside, color }: the selected pixels and the background color. */
  function shrinkWrap(img, loop, tolerance, share, all = false) {
    const w = img.width,
      h = img.height,
      n = w * h,
      rim = [];
    for (let p = 0; p < n; p++)
      if (loop[p]) {
        const x = p % w;
        if (!x || x === w - 1 || p < w || p >= n - w || !loop[p - 1] || !loop[p + 1] || !loop[p - w] || !loop[p + w])
          rim.push(p);
      }
    if (!rim.length) return null;
    const colors = commonColors(img, rim, tolerance, share),
      color = colors[0] || [255, 255, 255];
    if (commonColors(img, rim, 30, 0.95).length > 6) {
      const figure = findFigure(img, loop, (tolerance - 30) / 25, all);
      if (figure) return { inside: figure, color };
    }
    const back = spread(img, rim, loop, colors, tolerance);
    let inside = maskOf(n, i => loop[i] && !back[i]);
    const { id, list } = regions(inside, w, h),
      top = list.reduce((s, g) => Math.max(s, g ? g.n : 0), 0);
    const area = loop.reduce((s, v) => s + v, 0);
    if (top < 0.002 * area) inside = loop;
    else for (let i = 0; i < n; i++) if (inside[i] && list[id[i]].n < 0.00005 * area) inside[i] = 0; // noise
    return { inside, color };
  }

  // Widens a selection over its soft edge.
  function widen(m, w, h, r) {
    const d = distance(m, w, h, 1);
    return maskOf(w * h, i => d[i] <= r * r);
  }

  // Magic wand: the connected area with the color at p.
  function wand(img, p, tolerance) {
    const { data: d, width: w, height: h } = img,
      c = [d[4 * p], d[4 * p + 1], d[4 * p + 2]],
      n = w * h;
    const hit = spread(img, [p], new Uint8Array(n).fill(1), [c], tolerance),
      near = widen(hit, w, h, 1);
    return maskOf(n, i => hit[i] || (near[i] && far(d, i, c) <= Math.min(90, 3 * tolerance)));
  }

  // True when almost the whole border of the picture has one color.
  function plainBorder(img) {
    const w = img.width,
      h = img.height,
      rim = [];
    for (let x = 0; x < w; x++) rim.push(x, (h - 1) * w + x);
    for (let y = 0; y < h; y++) rim.push(y * w, y * w + w - 1);
    return commonColors(img, rim, 30, 0.8).length === 1;
  }

  Object.assign(Core, { shrinkWrap, widen, wand, plainBorder });
})();
