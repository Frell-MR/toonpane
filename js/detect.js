// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frank Beutell
// Picture to line mask.
// No page access (DOM), so it also runs in Node.js for the tests.
(() => {
  'use strict';
  const { distance, maskOf, removeSpecks, boxBlur, extreme, outside, regions, filled, cut } = Core;

  function toGray(img) {
    const { data, width: w, height: h } = img,
      g = new Float32Array(w * h);
    for (let i = 0; i < g.length; i++) g[i] = 0.299 * data[4 * i] + 0.587 * data[4 * i + 1] + 0.114 * data[4 * i + 2];
    return g;
  }

  // Evens out lighting of a photographed drawing by dividing by the local background.
  function flattenLight(g, w, h) {
    const r = Math.max(4, Math.round(Math.max(w, h) / 24));
    let bg = boxBlur(g, w, h, r);
    for (let k = 0; k < 2; k++) {
      // take dark lines out of the estimate
      const t = new Float32Array(g.length);
      for (let i = 0; i < g.length; i++) t[i] = Math.max(g[i], bg[i]);
      bg = boxBlur(t, w, h, r);
    }
    return g.map((v, i) => Math.min(255, (245 * v) / Math.max(1, bg[i])));
  }

  function otsu(g) {
    const hist = new Float64Array(256);
    for (const v of g) hist[Math.max(0, Math.min(255, Math.round(v)))]++;
    let sum = 0;
    for (let i = 0; i < 256; i++) sum += i * hist[i];
    let wB = 0,
      sB = 0,
      best = -1,
      a = 0,
      b = 0;
    for (let t = 0; t < 255; t++) {
      wB += hist[t];
      if (!wB) continue;
      const wF = g.length - wB;
      if (!wF) break;
      sB += t * hist[t];
      const s = wB * wF * (sB / wB - (sum - sB) / wF) ** 2;
      if (s > best * 1.000001) {
        best = s;
        a = b = t;
      } else if (s >= best * 0.999999) b = t;
    }
    return best < 0 ? 128 : (a + b) / 2 + 1;
  }

  // Marks the border between a plain background and the figure, so the outer line is closed even where it is drawn faintly.
  function edgeOfFigure({ data: d }, m, w, h) {
    const n = w * h,
      rim = [];
    for (let x = 0; x < w; x++) rim.push(x, n - 1 - x);
    for (let y = 0; y < h; y++) rim.push(y * w, y * w + w - 1);
    const plain = [0, 1, 2].map(c => rim.map(p => d[4 * p + c]).sort((a, b) => a - b)[rim.length >> 1]);
    const other = maskOf(n, i => Math.max(...plain.map((v, c) => Math.abs(d[4 * i + c] - v))) > 30);
    if (rim.reduce((s, p) => s + other[p], 0) > 0.2 * rim.length) return; // no plain background
    const back = outside(other, w, h);
    for (let p = w + 1; p < n - w - 1; p++)
      if (!back[p] && (back[p - 1] || back[p + 1] || back[p - w] || back[p + w])) m[p] = 1;
  }

  /* Drawn lines in a colored picture. A line is darker than what lies on both of its sides, whatever the fill
   color is; a shadow or a dark fill is not. Returns null when the picture has no such lines. */
  function inkLines(g, w, h, sensitivity, img) {
    const n = w * h,
      r = Math.max(3, Math.round(Math.max(w, h) * 0.013)),
      s = (sensitivity - 50) / 50;
    const closed = extreme(extreme(g, w, h, r, 1), w, h, r, -1),
      depth = closed.map((v, i) => v - g[i]);
    const hist = new Uint32Array(256);
    let count = 0;
    // The ink color is taken from clear lines only: darkest in the middle, lighter on both sides
    const reach = Math.round(r / 2),
      clear = (p, d) => g[p] <= g[p - d] && g[p] <= g[p + d] && g[p] + 8 < Math.min(g[p - reach * d], g[p + reach * d]);
    for (let p = reach * w; p < n - reach * w; p++)
      if (depth[p] > 25 && (clear(p, 1) || clear(p, w))) {
        hist[Math.max(0, Math.min(255, Math.round(g[p])))]++;
        count++;
      }
    if (count < Math.max(w, h) / 4) return null;
    let ink = 0;
    for (let c = 0; ink < 255 && (c += hist[ink]) < count / 2;) ink++;
    // Very thin dark strokes always count: blurring makes them lighter, but fills are never that narrow.
    // Wider ones have to be about as dark as the ink; more contrast allows a lighter line.
    const q = Math.max(2, Math.round(Math.max(w, h) * 0.004)),
      near = extreme(extreme(g, w, h, q, 1), w, h, q, -1);
    const least = 18 * 4 ** -s,
      level = ink + 40 * s,
      sure = maskOf(
        n,
        i =>
          (depth[i] >= least && g[i] <= level + 0.35 * depth[i] + 0.4 * Math.max(0, depth[i] - 50)) ||
          g[i] <= level + 10,
      );
    // Between two darker lines lies a narrow fill, such as a finger, and not a stroke
    const between = i => {
      const x = i % w,
        y = (i / w) | 0;
      const line = (a, b) => {
        for (let k = 1; k <= 2 * q; k++) {
          const X = x + k * a,
            Y = y + k * b;
          if (X < 0 || Y < 0 || X >= w || Y >= h) return false;
          if (sure[Y * w + X] && g[Y * w + X] < g[i] - 25) return true;
        }
        return false;
      };
      return (
        (line(1, 0) && line(-1, 0)) ||
        (line(0, 1) && line(0, -1)) ||
        (line(1, 1) && line(-1, -1)) ||
        (line(1, -1) && line(-1, 1))
      );
    };
    const seed = maskOf(n, i => sure[i] || (near[i] - g[i] >= 1.2 * least && !between(i))),
      m = seed.slice();
    for (let p = w + 1; p < n - w - 1; p++)
      if (!seed[p] && depth[p] >= least / 2) {
        // soft edges of the lines
        for (const d of [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1])
          if (seed[p + d] && depth[p] > 0.5 * depth[p + d]) {
            m[p] = 1;
            break;
          }
      }
    // Short pieces without real ink are the tips of jagged shadows
    const { id, list } = regions(m, w, h, sure);
    for (let i = 0; i < n; i++) if (m[i] && !list[id[i]].max && list[id[i]].n < 10 * q * q) m[i] = 0;
    if (img) edgeOfFigure(img, m, w, h);
    return m;
  }

  // True when a plain threshold would turn large fills black that are lighter than the drawn lines.
  function looksColored(img, invert) {
    const w = img.width,
      h = img.height,
      n = w * h,
      g = toGray(img);
    if (invert) for (let i = 0; i < n; i++) g[i] = 255 - g[i];
    const ink = inkLines(g, w, h, 50);
    if (!ink) return false;
    const t = otsu(g),
      dark = maskOf(n, i => g[i] < t),
      inside = distance(dark, w, h, 0);
    let all = 0,
      fill = 0;
    for (let i = 0; i < n; i++) {
      all += dark[i];
      fill += !ink[i] && inside[i] > 9;
    }
    return fill > 0.15 * all;
  }

  // Removes parts that stand apart from the largest one and are much smaller (signature, date).
  function dropSmallParts(m, w, h) {
    const gap = 0.004 * Math.max(w, h),
      near = distance(filled(m, w, h, 8 * gap), w, h, 1),
      { id, list } = regions(
        maskOf(w * h, i => near[i] <= gap * gap),
        w,
        h,
      );
    const top = list.reduce((s, g) => Math.max(s, g ? g.n : 0), 0);
    for (let i = 0; i < m.length; i++) if (m[i] && list[id[i]].n < 0.05 * top) m[i] = 0;
  }

  // Sensitivity in percent (0..100): higher = more becomes a line. null = automatic.
  function threshold(img, o) {
    const w = img.width,
      h = img.height,
      m = new Uint8Array(w * h);
    if (o.mode === 'colors') {
      const d = img.data,
        k = 2,
        thr = 6 + (100 - o.sensitivity) * 1.4;
      const diff = (p, q) =>
        Math.max(Math.abs(d[p] - d[q]), Math.abs(d[p + 1] - d[q + 1]), Math.abs(d[p + 2] - d[q + 2]));
      for (let y = k; y < h - k; y++)
        for (let x = k; x < w - k; x++) {
          const i = y * w + x;
          if (diff(4 * (i - k), 4 * (i + k)) > thr || diff(4 * (i - k * w), 4 * (i + k * w)) > thr) m[i] = 1;
        }
      return { m, sensitivity: o.sensitivity };
    }
    let g = toGray(img);
    if (o.invert) for (let i = 0; i < g.length; i++) g[i] = 255 - g[i];
    if (o.ignoreFills) {
      const s = o.sensitivity ?? 50,
        ink = inkLines(g, w, h, s, img);
      if (ink) return { m: ink, sensitivity: s };
    }
    if (o.evenLight) g = flattenLight(g, w, h);
    const t = o.sensitivity == null ? otsu(g) : o.sensitivity * 2.55;
    for (let i = 0; i < g.length; i++) m[i] = g[i] < t ? 1 : 0;
    return { m, sensitivity: Math.round(t / 2.55) };
  }

  function detect(img, o) {
    const d = threshold(img, o);
    if (img.erase) cut(d.m, img.width, img.height, img.erase);
    return d;
  }

  // Line mask of the whole picture for the eraser view.
  function findLines(img, o) {
    const { m } = detect(img, o),
      w = img.width,
      h = img.height;
    removeSpecks(m, w, h, 1, w * h * 0.00003);
    if (o.mainOnly) dropSmallParts(m, w, h);
    return m;
  }

  // Part of the image that holds the motif (fractions 0..1), found on a small preview image.
  function findMotif(img, o) {
    const { m } = detect(
        img,
        o.mode === 'lines' && o.ignoreFills ? { ...o, ignoreFills: false, sensitivity: null } : o,
      ),
      w = img.width,
      h = img.height;
    // Light parts of the figure, such as fingers, belong to it as well
    if (o.mode === 'lines' && o.ignoreFills) edgeOfFigure(img, m, w, h);
    removeSpecks(m, w, h, 1, w * h * 0.00012);
    if (o.mainOnly) dropSmallParts(m, w, h);
    let x0 = w,
      y0 = h,
      x1 = -1,
      y1 = -1;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (m[y * w + x]) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
    if (x1 < 0) return null;
    const p = 2;
    x0 = Math.max(0, x0 - p);
    y0 = Math.max(0, y0 - p);
    x1 = Math.min(w, x1 + 1 + p);
    y1 = Math.min(h, y1 + 1 + p);
    return { x: x0 / w, y: y0 / h, w: (x1 - x0) / w, h: (y1 - y0) / h };
  }

  Object.assign(Core, { looksColored, dropSmallParts, detect, findLines, findMotif });
})();
