// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frell-MR and contributors
// Finds areas between the lines that are too narrow, and merges or fills them.
// No page access (DOM), so it also runs in Node.js for the tests.
(() => {
  'use strict';
  const { distance, maskOf, outside, regions } = Core;

  // Enclosed areas between the lines: size, box, and the point farthest from any line with its free width in pixels
  function areasOf(m, w, h) {
    const out = outside(m, w, h),
      toLine = distance(m, w, h, 1),
      id = new Int32Array(w * h),
      list = [null],
      st = new Int32Array(w * h);
    for (let s = 0; s < m.length; s++) {
      if (m[s] || out[s] || id[s]) continue;
      const k = list.length,
        g = { k, n: 0, max: 0, at: s, x0: w, y0: h, x1: 0, y1: 0 };
      list.push(g);
      let e = 0;
      st[e++] = s;
      id[s] = k;
      while (e) {
        const p = st[--e],
          x = p % w,
          y = (p / w) | 0;
        g.n++;
        if (toLine[p] > g.max) {
          g.max = toLine[p];
          g.at = p;
        }
        if (x < g.x0) g.x0 = x;
        if (x > g.x1) g.x1 = x;
        if (y < g.y0) g.y0 = y;
        if (y > g.y1) g.y1 = y;
        for (const q of [p - 1, p + 1, p - w, p + w])
          if (q >= 0 && q < m.length && !m[q] && !out[q] && !id[q]) {
            id[q] = k;
            st[e++] = q;
          } // the outside surrounds everything, so no wrap-around
      }
      g.width = 2 * Math.sqrt(g.max);
      g.x = g.at % w;
      g.y = (g.at / w) | 0;
    }
    return { id, list: list.slice(1) };
  }

  // The enclosed area at a point, or the closest one within `reach` pixels
  function areaAt(areas, w, h, x, y, reach) {
    let best = 0,
      far = reach * reach + 1;
    for (let Y = Math.max(0, Math.floor(y - reach)); Y <= Math.min(h - 1, y + reach); Y++)
      for (let X = Math.max(0, Math.floor(x - reach)); X <= Math.min(w - 1, x + reach); X++) {
        const k = areas.id[Y * w + X],
          d = (X - x) ** 2 + (Y - y) ** 2;
        if (k && d < far) {
          far = d;
          best = k;
        }
      }
    return best ? areas.list[best - 1] : null;
  }

  /* Removes the line between area g and the neighbor with the longest shared line.
   The outline is never removed. Returns false if no line up to `thick` pixels separates g from another area. */
  function merge(m, w, h, areas, g, thick) {
    const pad = Math.ceil(1.5 * thick) + 2,
      x0 = Math.max(0, g.x0 - pad),
      y0 = Math.max(0, g.y0 - pad),
      W = Math.min(w, g.x1 + pad + 1) - x0,
      H = Math.min(h, g.y1 + pad + 1) - y0;
    const id = new Int32Array(W * H);
    for (let y = 0; y < H; y++) id.set(areas.id.subarray((y + y0) * w + x0, (y + y0) * w + x0 + W), y * W);
    const wall = (x, y) => m[(y + y0) * w + x + x0],
      own = distance(
        maskOf(W * H, i => id[i] === g.k),
        W,
        H,
        1,
      ),
      t2 = thick * thick;
    const near = new Set();
    for (let i = 0; i < id.length; i++) if (id[i] && id[i] !== g.k && own[i] <= t2) near.add(id[i]);
    let best = null;
    for (const k of near) {
      const other = distance(
          maskOf(W * H, i => id[i] === k),
          W,
          H,
          1,
        ),
        sum = new Float32Array(W * H).fill(1e9);
      let least = 1e9;
      for (let y = 0, i = 0; y < H; y++)
        for (let x = 0; x < W; x++, i++)
          if (wall(x, y)) {
            sum[i] = Math.sqrt(own[i]) + Math.sqrt(other[i]);
            if (sum[i] < least) least = sum[i];
          }
      if (least > thick) continue;
      const limit = Math.min(thick + 1, 1.5 * least + 1);
      let n = 0;
      for (const s of sum) if (s <= limit) n++;
      if (!best || n / least > best.length) best = { k, length: n / least, least, sum, limit };
    }
    if (!best) return false;
    const line = maskOf(W * H, i => wall(i % W, (i / W) | 0)),
      gone = maskOf(W * H, i => line[i] && best.sum[i] <= best.limit),
      before = regions(line, W, H).id,
      hit = new Set();
    let size = 0;
    for (let i = 0; i < gone.length; i++)
      if (gone[i]) {
        size++;
        hit.add(before[i]);
      }
    // Where the line ends at another one, only the line itself goes and no dent is left in the other one
    const r2 = (0.75 * best.least) ** 2,
      open = maskOf(W * H, i => gone[i] || id[i] === g.k || id[i] === best.k),
      deep = distance(open, W, H, 0),
      body = distance(
        maskOf(W * H, i => deep[i] > r2),
        W,
        H,
        1,
      );
    for (let i = 0; i < gone.length; i++)
      if (gone[i] && body[i] > r2) {
        gone[i] = 0;
        size--;
      }
    // Short remains of the removed line go too, but nothing that continues beyond this box
    const rest = regions(
        maskOf(W * H, i => hit.has(before[i]) && !gone[i]),
        W,
        H,
      ),
      far = new Set([0]);
    for (let i = 0; i < W * H; i++)
      if (i < W || i >= W * (H - 1) || i % W === 0 || i % W === W - 1) far.add(rest.id[i]);
    for (let i = 0; i < W * H; i++)
      if (gone[i] || (!far.has(rest.id[i]) && rest.list[rest.id[i]].n < size))
        m[(((i / W) | 0) + y0) * w + (i % W) + x0] = 0;
    return true;
  }

  /* Changes m. `points` are choices for single areas in pixels, { type: 'merge' | 'fill' | 'keep', x, y }; they win over o.simplify,
   which applies to every area narrower than o.warnArea. Returns the areas that are left, the narrow ones among them (without those kept by choice) and what was done. */
  function simplify(m, w, h, o, ppm, points = []) {
    const all = o.simplify || 'keep',
      narrow = o.warnArea * ppm,
      thick = Math.max(3 * o.minLine, 2.5) * ppm,
      done = [];
    let todo = points.filter(p => p.type !== 'keep'),
      areas = areasOf(m, w, h);
    const kept = points.filter(p => p.type === 'keep'),
      find = p => areaAt(areas, w, h, p.x, p.y, ppm);
    for (let pass = 0; pass < 8; pass++) {
      const jobs = new Map(),
        later = [],
        keep = new Set(kept.map(p => find(p)?.k));
      for (const p of todo) {
        const g = find(p);
        if (!g) continue;
        if (jobs.has(g.k)) later.push(p);
        else jobs.set(g.k, { g, type: p.type, x: p.x, y: p.y, point: p });
      }
      if (all !== 'keep')
        for (const g of areas.list)
          if (g.width < narrow && !jobs.has(g.k) && !keep.has(g.k)) jobs.set(g.k, { g, type: all, x: g.x, y: g.y });
      todo = later;
      if (!jobs.size) break;
      // Smallest first; two neighbors are not merged with each other's old shape in one pass
      const list = [...jobs.values()].sort((a, b) => a.g.n - b.g.n);
      for (const j of list) {
        const merged = j.type === 'merge' && merge(m, w, h, areas, j.g, thick);
        if (!merged) {
          const { g } = j;
          for (let y = g.y0; y <= g.y1; y++)
            for (let x = g.x0; x <= g.x1; x++) if (areas.id[y * w + x] === g.k) m[y * w + x] = 1;
        }
        done.push({ x: j.x, y: j.y, type: merged ? 'merge' : 'fill', point: j.point });
      }
      areas = areasOf(m, w, h);
    }
    const keep = new Set();
    for (const p of kept) {
      const g = find(p);
      if (g && g.width < narrow && !keep.has(g.k)) {
        keep.add(g.k);
        done.push({ x: p.x, y: p.y, type: 'keep', point: p });
      }
    }
    return { areas, narrow: areas.list.filter(g => g.width < narrow && !keep.has(g.k)), done };
  }

  Object.assign(Core, { areaAt, simplify });
})();
