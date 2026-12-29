// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frell-MR and contributors
// Erased areas and finding the part under a tap.
// No page access (DOM), so it also runs in Node.js for the tests.
(() => {
  'use strict';
  const { distance, maskOf, outside, regions, filled } = Core;

  /* Removes erased areas from the line mask. Where the cut opens a filled figure, a new line closes it along the cut;
   small nicks are smoothed over. Erasing inside a figure only removes the lines there. */
  function cut(m, w, h, erase) {
    const n = w * h,
      long = Math.max(w, h),
      before = filled(m, w, h, 0.015 * long),
      r2 = (0.008 * long) ** 2;
    for (let i = 0; i < n; i++) if (erase[i]) m[i] = 0;
    const open = outside(
        maskOf(n, i => before[i] && !erase[i]),
        w,
        h,
      ),
      solid = open.map(v => 1 - v);
    // Heal nicks, but only in thick parts of the figure and not across single strokes
    const near = distance(solid, w, h, 1),
      back = distance(
        maskOf(n, i => near[i] <= r2),
        w,
        h,
        0,
      );
    const deep = distance(before, w, h, 0),
      body = distance(
        maskOf(n, i => deep[i] > r2),
        w,
        h,
        1,
      );
    for (let i = 0; i < n; i++) if (!solid[i] && before[i] && back[i] > r2 && body[i] <= r2) solid[i] = 1;
    for (let p = w; p < n - w; p++)
      if (solid[p])
        for (const q of [p - 1, p + 1, p - w, p + w])
          if (!solid[q] && (before[q] || erase[p])) {
            m[p] = 1;
            break;
          }
  }

  /* The part of the drawing at a point, for removing it with one tap: a loose group next to the main figure,
   or a separate detail inside it. */
  function partAt(m, w, h, x, y) {
    const n = w * h,
      long = Math.max(w, h),
      reach = Math.ceil(0.025 * long),
      gap = 0.004 * long;
    const pick = id => {
      let best = 0,
        far = reach * reach + 1;
      for (let Y = Math.max(0, Math.floor(y) - reach); Y <= Math.min(h - 1, y + reach); Y++)
        for (let X = Math.max(0, Math.floor(x) - reach); X <= Math.min(w - 1, x + reach); X++) {
          const p = Y * w + X,
            s = (X - x) ** 2 + (Y - y) ** 2;
          if (id[p] && s < far) {
            far = s;
            best = id[p];
          }
        }
      return best;
    };
    const all = filled(m, w, h, 8 * gap),
      near = distance(all, w, h, 1),
      groups = regions(
        maskOf(n, i => near[i] <= (2 * gap) ** 2),
        w,
        h,
      );
    const g = pick(groups.id);
    if (!g) return { reason: 'nothing' };
    const top = groups.list.reduce((s, v, i) => (v && v.n > (groups.list[s]?.n || 0) ? i : s), 0);
    if (g !== top) return { part: maskOf(n, i => groups.id[i] === g) };
    const toLine = distance(m, w, h, 1),
      pieces = regions(
        maskOf(n, i => toLine[i] <= 2),
        w,
        h,
      ),
      k = pick(pieces.id);
    if (!k) return { reason: 'nothing' };
    const toOpen = distance(outside(all, w, h), w, h, 1);
    for (let i = 0; i < n; i++) if (pieces.id[i] === k && toOpen[i] <= 9) return { reason: 'outline' };
    const piece = distance(
      filled(
        maskOf(n, i => pieces.id[i] === k),
        w,
        h,
        0,
      ),
      w,
      h,
      1,
    );
    return { part: maskOf(n, i => piece[i] <= 4) };
  }

  Object.assign(Core, { cut, partAt });
})();
