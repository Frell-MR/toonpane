// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frank Beutell
// Line mask to contours in mm, and the size that keeps fine details printable.
// No page access (DOM), so it also runs in Node.js for the tests.
(() => {
  'use strict';
  const {
    distance,
    maskOf,
    removeSpecks,
    enforceMinWidth,
    boxBlur,
    outside,
    regions,
    dropSmallParts,
    detect,
    addOutline,
    closeInside,
    simplify,
    smoothLines,
    smoothPath,
  } = Core;

  /* Smallest motif size in mm at which the areas between the lines survive printing, or 0 without such areas.
   Lines are widened to the minimum width, which takes room from their neighbors; `clear` mm must be left. */
  function sizeForDetails(img, o, clear = 1.2, most = 200) {
    const w = img.width,
      h = img.height,
      long = Math.max(w, h),
      { m } = detect(img, o);
    const speck = Math.max(9, o.specks * (long / most) ** 2);
    removeSpecks(m, w, h, 1, speck);
    removeSpecks(m, w, h, 0, speck);
    if (o.mainOnly) dropSmallParts(m, w, h);
    const inside = distance(m, w, h, 0),
      widths = [];
    for (let p = w; p < m.length - w; p++)
      if (m[p] && inside[p] >= Math.max(inside[p - 1], inside[p + 1], inside[p - w], inside[p + w]))
        widths.push(2 * Math.sqrt(inside[p]) - 1);
    if (!widths.length) return 0;
    const line = widths.sort((a, b) => a - b)[widths.length >> 1],
      open = outside(m, w, h);
    const { list } = regions(
      maskOf(w * h, i => !m[i] && !open[i]),
      w,
      h,
      distance(m, w, h, 1),
    );
    // Free width at size s: gap * s / long - max(0, minLine - line * s / long)
    const need = list
      .filter(Boolean)
      .map(g => {
        const gap = 2 * Math.sqrt(g.max) - 1;
        return long * Math.max(clear / gap, (clear + o.minLine) / (gap + line));
      })
      .filter(s => s <= most)
      .sort((a, b) => a - b); // what stays too fine at the largest size does not count
    return need.length ? need[Math.ceil(need.length * 0.9) - 1] : 0;
  }

  // 0.5 iso line of a field as closed rings (marching squares, linearly interpolated).
  function isoRings(f, w, h) {
    const next = new Map(),
      pts = new Map();
    const H = (x, y) => 2 * (y * w + x),
      V = (x, y) => 2 * (y * w + x) + 1; // edge ids
    const F = (x, y) => f[y * w + x],
      at = (a, b) => (0.5 - a) / (b - a),
      link = (a, b) => next.set(a, b);
    const hor = (x, y) => {
      const k = H(x, y);
      if (!pts.has(k)) pts.set(k, [x + at(F(x, y), F(x + 1, y)), y]);
      return k;
    };
    const ver = (x, y) => {
      const k = V(x, y);
      if (!pts.has(k)) pts.set(k, [x, y + at(F(x, y), F(x, y + 1))]);
      return k;
    };
    for (let y = 0; y < h - 1; y++)
      for (let x = 0; x < w - 1; x++) {
        const a = F(x, y) >= 0.5,
          b = F(x + 1, y) >= 0.5,
          c = F(x + 1, y + 1) >= 0.5,
          d = F(x, y + 1) >= 0.5;
        const cell = a * 1 + b * 2 + c * 4 + d * 8;
        if (!cell || cell === 15) continue;
        const T = () => hor(x, y),
          B = () => hor(x, y + 1),
          L = () => ver(x, y),
          R = () => ver(x + 1, y);
        // The inside is always on the same side, so rings close unambiguously.
        switch (cell) {
          case 1:
            link(L(), T());
            break;
          case 2:
            link(T(), R());
            break;
          case 3:
            link(L(), R());
            break;
          case 4:
            link(R(), B());
            break;
          case 5:
            link(L(), T());
            link(R(), B());
            break;
          case 6:
            link(T(), B());
            break;
          case 7:
            link(L(), B());
            break;
          case 8:
            link(B(), L());
            break;
          case 9:
            link(B(), T());
            break;
          case 10:
            link(T(), R());
            link(B(), L());
            break;
          case 11:
            link(B(), R());
            break;
          case 12:
            link(R(), L());
            break;
          case 13:
            link(R(), T());
            break;
          case 14:
            link(T(), L());
            break;
        }
      }
    const rings = [];
    while (next.size) {
      const ring = [];
      for (let k = next.keys().next().value; next.has(k);) {
        ring.push(pts.get(k));
        const n = next.get(k);
        next.delete(k);
        k = n;
      }
      if (ring.length > 3) rings.push(ring);
    }
    return rings;
  }

  /* Image (already cropped to the motif) -> rings in mm, origin at the center, y up.
   `points`: choices for single narrow areas, in fractions of the image. */
  function traceLines(img, o, points = []) {
    const { m: raw, sensitivity } = detect(img, o),
      ppm = Math.max(img.width, img.height) / o.size; // pixels per mm
    // Padding so widened lines are not cut off at the image border
    const p = Math.ceil((o.minLine + (o.outline ? o.outlineExtra : 0) + 1) * ppm) + 4,
      w = img.width + 2 * p,
      h = img.height + 2 * p,
      m = new Uint8Array(w * h);
    for (let y = 0; y < img.height; y++) m.set(raw.subarray(y * img.width, (y + 1) * img.width), (y + p) * w + p);
    const speck = o.specks * ppm * ppm;
    if (speck > 1) {
      removeSpecks(m, w, h, 1, speck);
      removeSpecks(m, w, h, 0, speck);
    }
    if (o.mainOnly) dropSmallParts(m, w, h);
    if (o.hollow) {
      // large black areas keep only their border
      const inside = distance(m, w, h, 0),
        r = 1.6 * ppm,
        deep = maskOf(w * h, i => inside[i] > r * r);
      if (deep.includes(1)) {
        const to = distance(deep, w, h, 1),
          edge = Math.max(1.2, o.minLine) * ppm;
        for (let i = 0; i < m.length; i++) if (m[i] && to[i] < r * r && inside[i] > edge * edge) m[i] = 0;
      }
    }
    if (o.smooth > 0) smoothLines(m, w, h, o.smooth, ppm);
    enforceMinWidth(m, w, h, o.minLine * ppm);
    const notes = o.outline ? addOutline(m, w, h, o, ppm) : [];
    // In color, a tongue must not run into the face through a break in the line, so small gaps are closed on their own there
    if (o.colors > 2)
      closeInside(m, w, h, 0.6 * ppm, o.minLine * ppm, i => {
        const x = Math.min(img.width - 1, Math.max(0, (i % w) - p)),
          y = Math.min(img.height - 1, Math.max(0, Math.floor(i / w) - p)),
          q = 4 * (y * img.width + x);
        return [img.data[q], img.data[q + 1], img.data[q + 2]];
      });
    if (o.closeInner > 0) closeInside(m, w, h, o.closeInner * ppm, o.minLine * ppm);
    removeSpecks(m, w, h, 0, Math.max(speck, 0.16 * ppm * ppm)); // close tiny holes
    const { areas, narrow, done } = simplify(
      m,
      w,
      h,
      o,
      ppm,
      points.map(q => ({ ...q, x: q.x * img.width + p, y: q.y * img.height + p })),
    );
    if (done.length) removeSpecks(m, w, h, 1, Math.max(speck, o.minLine * o.minLine * ppm * ppm * 2)); // loose ends of removed lines
    let black = 0;
    const f = new Float32Array(w * h);
    for (let i = 0; i < m.length; i++) {
      f[i] = m[i];
      black += m[i];
    }
    const field = boxBlur(boxBlur(f, w, h, 1), w, h, 1);
    // The mask has only full pixels; smoothing over 2 mm removes their steps from slanted edges
    const rings = isoRings(field, w, h).map(r =>
      smoothPath(r, 2 * ppm, true).map(([x, y]) => [(x - (w - 1) / 2) / ppm, ((h - 1) / 2 - y) / ppm]),
    );
    return {
      rings,
      sensitivity,
      notes,
      coverage: black / (img.width * img.height),
      relief: { m, w, h, pad: p, ppm, areas, narrow, done },
    };
  }

  Object.assign(Core, { sizeForDetails, traceLines });
})();
