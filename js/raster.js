// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frell-MR and contributors
// Raster helpers: distance maps, regions, thinning, minimum line width.
// No page access (DOM), so it also runs in Node.js for the tests.
(() => {
  'use strict';

  // Exact squared Euclidean distance to the nearest pixel with src[i] === target (Felzenszwalb and Huttenlocher 2012).
  function distance(src, w, h, target) {
    const INF = 1e12,
      n = Math.max(w, h),
      out = new Float32Array(w * h);
    const f = new Float64Array(n),
      d = new Float64Array(n),
      v = new Int32Array(n),
      z = new Float64Array(n + 1);
    const pass = len => {
      // Lower envelope of one parabola per pixel: v holds their positions, z where each one starts to be the lowest
      const meet = (p, q) => (f[q] - f[p] + q * q - p * p) / (2 * (q - p));
      let k = 0;
      v[0] = 0;
      z[0] = -Infinity;
      for (let q = 1; q < len; q++) {
        let s = meet(v[k], q);
        while (s <= z[k]) {
          k--;
          s = meet(v[k], q);
        }
        k++;
        v[k] = q;
        z[k] = s;
      }
      z[k + 1] = Infinity;
      k = 0;
      for (let q = 0; q < len; q++) {
        while (z[k + 1] < q) k++;
        const p = v[k];
        d[q] = (q - p) * (q - p) + f[p];
      }
    };
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) f[y] = src[y * w + x] === target ? 0 : INF;
      pass(h);
      for (let y = 0; y < h; y++) out[y * w + x] = Math.min(d[y], INF);
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) f[x] = out[y * w + x];
      pass(w);
      for (let x = 0; x < w; x++) out[y * w + x] = Math.min(d[x], INF);
    }
    return out;
  }

  const maskOf = (n, f) => {
    const m = new Uint8Array(n);
    for (let i = 0; i < n; i++) m[i] = f(i) ? 1 : 0;
    return m;
  };

  // Flips connected regions of `value` that are smaller than minArea pixels.
  function removeSpecks(m, w, h, value, minArea) {
    const seen = new Uint8Array(w * h),
      st = new Int32Array(w * h),
      eight = value === 1;
    for (let s = 0; s < m.length; s++) {
      if (m[s] !== value || seen[s]) continue;
      let a = 0,
        e = 0;
      st[e++] = s;
      seen[s] = 1;
      while (a < e) {
        const p = st[a++],
          x = p % w,
          y = (p / w) | 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            if ((!dx && !dy) || (!eight && dx && dy)) continue;
            const X = x + dx,
              Y = y + dy;
            if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
            const q = Y * w + X;
            if (m[q] === value && !seen[q]) {
              seen[q] = 1;
              st[e++] = q;
            }
          }
      }
      if (e < minArea) for (let i = 0; i < e; i++) m[st[i]] = 1 - value;
    }
  }

  // Zhang-Suen thinning. Only called on thin regions, so it needs few passes.
  function skeleton(m, w, h) {
    let active = [];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (m[y * w + x]) active.push(y * w + x);
    for (let changed = true; changed;) {
      changed = false;
      for (let t = 0; t < 2; t++) {
        const drop = [];
        for (const p of active) {
          const a = m[p - w],
            b = m[p - w + 1],
            c = m[p + 1],
            d = m[p + w + 1],
            e = m[p + w],
            f = m[p + w - 1],
            g = m[p - 1],
            i = m[p - w - 1];
          const s = a + b + c + d + e + f + g + i;
          if (s < 2 || s > 6) continue;
          if ((!a && b) + (!b && c) + (!c && d) + (!d && e) + (!e && f) + (!f && g) + (!g && i) + (!i && a) !== 1)
            continue;
          if (t ? (a && c && g) || (a && e && g) : (a && c && e) || (c && e && g)) continue;
          drop.push(p);
        }
        if (drop.length) {
          changed = true;
          for (const p of drop) m[p] = 0;
          active = active.filter(p => m[p]);
        }
      }
    }
    return m;
  }

  // Widens everything narrower than `target` pixels to that width; wider parts stay unchanged.
  function enforceMinWidth(m, w, h, target) {
    const r = target / 2,
      n = w * h;
    const inside = distance(m, w, h, 0),
      rk = Math.max(0.5, r - 0.5);
    const toWide = distance(
        maskOf(n, i => inside[i] > rk * rk),
        w,
        h,
        1,
      ),
      limit = (rk + 0.5 * r) ** 2;
    let count = 0;
    const thin = maskOf(n, i => m[i] && toWide[i] > limit && ++count);
    if (!count) return;
    const toLine = distance(skeleton(thin, w, h), w, h, 1),
      r2 = Math.max(0, r - 0.35) ** 2;
    for (let i = 0; i < n; i++) if (toLine[i] <= r2) m[i] = 1;
  }

  function boxBlur(a, w, h, r) {
    const b = new Float32Array(a.length),
      n = 2 * r + 1;
    for (let y = 0; y < h; y++) {
      let s = 0;
      const o = y * w;
      for (let x = -r; x <= r; x++) s += a[o + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        b[o + x] = s / n;
        s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)];
      }
    }
    const c = new Float32Array(a.length);
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let y = -r; y <= r; y++) s += b[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) {
        c[y * w + x] = s / n;
        s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x];
      }
    }
    return c;
  }

  // Largest (sign 1) or smallest (sign -1) value within a square of radius r (van Herk).
  function extreme(a, w, h, r, sign) {
    const run = (src, len, count, step, jump) => {
      const k = 2 * r + 1,
        n = len + 2 * r,
        dst = new Float32Array(src.length),
        f = new Float32Array(n),
        b = new Float32Array(n),
        v = new Float32Array(n);
      for (let c = 0; c < count; c++) {
        const o = c * jump;
        for (let i = 0; i < n; i++) v[i] = sign * src[o + Math.min(len - 1, Math.max(0, i - r)) * step];
        for (let i = 0; i < n; i++) f[i] = i % k ? Math.max(f[i - 1], v[i]) : v[i];
        for (let i = n - 1; i >= 0; i--) b[i] = i === n - 1 || i % k === k - 1 ? v[i] : Math.max(b[i + 1], v[i]);
        for (let i = 0; i < len; i++) dst[o + i * step] = sign * Math.max(b[i], f[i + 2 * r]);
      }
      return dst;
    };
    return run(run(a, w, h, 1, w), h, w, w, 1);
  }

  // Pixels reachable from the image border without crossing `wall`.
  function outside(wall, w, h) {
    const a = new Uint8Array(w * h),
      st = new Int32Array(w * h);
    let e = 0;
    const visit = q => {
      if (!wall[q] && !a[q]) {
        a[q] = 1;
        st[e++] = q;
      }
    };
    for (let x = 0; x < w; x++) {
      visit(x);
      visit((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      visit(y * w);
      visit(y * w + w - 1);
    }
    while (e) {
      const p = st[--e],
        x = p % w;
      if (x) visit(p - 1);
      if (x < w - 1) visit(p + 1);
      if (p >= w) visit(p - w);
      if (p < (h - 1) * w) visit(p + w);
    }
    return a;
  }

  // Connected regions (value 1) with their area and the largest `measure` inside.
  function regions(m, w, h, measure) {
    const id = new Int32Array(w * h),
      list = [null],
      st = new Int32Array(w * h);
    for (let s = 0; s < m.length; s++) {
      if (!m[s] || id[s]) continue;
      const g = { n: 0, max: 0 },
        k = list.push(g) - 1;
      let e = 0;
      st[e++] = s;
      id[s] = k;
      while (e) {
        const p = st[--e],
          x = p % w;
        g.n++;
        if (measure && measure[p] > g.max) g.max = measure[p];
        for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w])
          if (q >= 0 && q < m.length && m[q] && !id[q]) {
            id[q] = k;
            st[e++] = q;
          }
      }
    }
    return { id, list };
  }

  // Drawing with all enclosed areas filled; gaps up to `gap` pixels count as closed.
  function filled(m, w, h, gap) {
    const n = w * h,
      solid = outside(m, w, h).map(v => 1 - v);
    if (gap < 1) return solid;
    const near = distance(m, w, h, 1),
      g2 = (gap / 2) ** 2;
    const open = outside(
        maskOf(n, i => near[i] <= g2),
        w,
        h,
      ),
      toOpen = distance(open, w, h, 1);
    // Accept real new areas only, not the small wedges in acute corners
    const { id, list } = regions(
      maskOf(n, i => !solid[i] && toOpen[i] > g2),
      w,
      h,
    );
    for (let i = 0; i < n; i++) if (id[i] && list[id[i]].n > 3 * gap * gap) solid[i] = 1;
    return solid;
  }

  globalThis.Core = {
    distance,
    maskOf,
    removeSpecks,
    skeleton,
    enforceMinWidth,
    boxBlur,
    extreme,
    outside,
    regions,
    filled,
  };
})();
