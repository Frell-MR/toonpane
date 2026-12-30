// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frank Beutell
// Separates a figure from a busy background (GrabCut, Rother, Kolmogorov and Blake 2004).
// No page access (DOM), so it also runs in Node.js for the tests.
(() => {
  'use strict';
  const { distance, maskOf, regions } = Core;

  /* Cheapest border between two sides of a pixel grid (maximum flow, Boykov and Kolmogorov 2004).
   gain: how much better a pixel fits side 1 than side 0. link: cost of separating a pixel from its eight neighbors,
   in the order of `steps`; the outermost pixels need links of 0. Changes both. Returns 1 for the pixels on side 1.
   Two trees grow from both sides. Where they meet, flow is pushed through until a link is used up,
   and the branches that lost their link look for a new parent. */
  function minCut(w, gain, link) {
    const n = gain.length,
      steps = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1],
      ROOT = 8,
      NONE = 9;
    const tree = new Uint8Array(n), // 1: side 1, 2: side 0
      parent = new Uint8Array(n).fill(NONE), // direction, or ROOT
      stamp = new Int32Array(n), // when the distance was last known to be right
      depth = new Int32Array(n);
    const queue = new Int32Array(n + 1),
      waiting = new Uint8Array(n);
    let head = 0,
      tail = 0,
      time = 0,
      orphans = [];
    const wake = p => {
      if (waiting[p]) return;
      waiting[p] = 1;
      queue[tail] = p;
      tail = tail === n ? 0 : tail + 1;
    };
    // Room for more flow between p and its neighbor in direction d, seen from the root of the tree of p
    const room = (p, d) => (tree[p] === 1 ? link[8 * p + d] : link[8 * (p + steps[d]) + 7 - d]);

    for (let p = 0; p < n; p++)
      if (gain[p]) {
        tree[p] = gain[p] > 0 ? 1 : 2;
        parent[p] = ROOT;
        depth[p] = 1;
        wake(p);
      }

    // Pushes flow from the root of tree 1 through p and its neighbor in direction d to the root of tree 2
    const push = (p, d) => {
      const q = p + steps[d];
      let flow = link[8 * p + d],
        i;
      for (i = p; parent[i] !== ROOT; i += steps[parent[i]])
        flow = Math.min(flow, link[8 * (i + steps[parent[i]]) + 7 - parent[i]]);
      flow = Math.min(flow, gain[i]);
      for (i = q; parent[i] !== ROOT; i += steps[parent[i]]) flow = Math.min(flow, link[8 * i + parent[i]]);
      flow = Math.min(flow, -gain[i]);
      const lost = i => {
        parent[i] = NONE;
        orphans.push(i);
      };
      link[8 * p + d] -= flow;
      link[8 * q + 7 - d] += flow;
      for (i = p; parent[i] !== ROOT;) {
        const e = parent[i],
          j = i + steps[e];
        link[8 * i + e] += flow;
        if ((link[8 * j + 7 - e] -= flow) <= 0) lost(i);
        i = j;
      }
      if ((gain[i] -= flow) <= 0) lost(i);
      for (i = q; parent[i] !== ROOT;) {
        const e = parent[i],
          j = i + steps[e];
        link[8 * j + 7 - e] += flow;
        if ((link[8 * i + e] -= flow) <= 0) lost(i);
        i = j;
      }
      if ((gain[i] += flow) >= 0) lost(i);
    };

    // Finds a new parent that is still connected to the root, or gives the pixel up
    const adopt = p => {
      let best = NONE,
        least = Infinity;
      for (let d = 0; d < 8; d++) {
        const q = p + steps[d];
        if (tree[q] !== tree[p] || parent[q] === NONE) continue;
        if (!((tree[p] === 1 ? link[8 * q + 7 - d] : link[8 * p + d]) > 0)) continue;
        let k = 0,
          i = q;
        while (true) {
          if (stamp[i] === time) {
            k += depth[i];
            break;
          }
          k++;
          if (parent[i] === ROOT) {
            stamp[i] = time;
            depth[i] = 1;
            break;
          }
          if (parent[i] === NONE) {
            k = Infinity;
            break;
          }
          i += steps[parent[i]];
        }
        if (k === Infinity) continue;
        if (k < least) {
          least = k;
          best = d;
        }
        for (i = q; stamp[i] !== time; i += steps[parent[i]]) {
          stamp[i] = time;
          depth[i] = k--;
        }
      }
      if (best !== NONE) {
        parent[p] = best;
        stamp[p] = time;
        depth[p] = least + 1;
        return;
      }
      for (let d = 0; d < 8; d++) {
        const q = p + steps[d];
        if (tree[q] !== tree[p]) continue;
        if ((tree[p] === 1 ? link[8 * q + 7 - d] : link[8 * p + d]) > 0) wake(q);
        if (parent[q] < ROOT && q + steps[parent[q]] === p) {
          parent[q] = NONE;
          orphans.push(q);
        }
      }
      tree[p] = 0;
    };

    while (head !== tail) {
      const p = queue[head];
      let met = -1;
      if (tree[p])
        for (let d = 0; d < 8; d++) {
          if (!(room(p, d) > 0)) continue;
          const q = p + steps[d];
          if (!tree[q]) {
            tree[q] = tree[p];
            parent[q] = 7 - d;
            stamp[q] = stamp[p];
            depth[q] = depth[p] + 1;
            wake(q);
          } else if (tree[q] !== tree[p]) {
            met = d;
            break;
          } else if (stamp[q] <= stamp[p] && depth[q] > depth[p]) {
            parent[q] = 7 - d;
            stamp[q] = stamp[p];
            depth[q] = depth[p] + 1;
          }
        }
      if (met < 0) {
        head = head === n ? 0 : head + 1;
        waiting[p] = 0;
        continue;
      }
      time++;
      if (tree[p] === 1) push(p, met);
      else push(p + steps[met], 7 - met);
      while (orphans.length) {
        const list = orphans;
        orphans = [];
        for (const o of list) adopt(o);
      }
    }
    return tree.map(t => (t === 1 ? 1 : 0));
  }

  // Colors of a set of pixels as a mixture of `K` normal distributions
  const K = 5;
  // Each pixel goes to the nearest of K centers (k-means), started with far apart colors
  function groupPixels(d, pixels) {
    const step = Math.max(1, Math.floor(pixels.length / 3000)),
      some = pixels.filter((_, i) => i % step === 0),
      at = p => [d[4 * p], d[4 * p + 1], d[4 * p + 2]];
    const far = (p, c) => (d[4 * p] - c[0]) ** 2 + (d[4 * p + 1] - c[1]) ** 2 + (d[4 * p + 2] - c[2]) ** 2;
    const centers = [0, 1, 2].map(c => some.reduce((s, p) => s + d[4 * p + c], 0) / some.length);
    let list = [centers];
    while (list.length < K) {
      let most = -1,
        next = some[0];
      for (const p of some) {
        const v = Math.min(...list.map(c => far(p, c)));
        if (v > most) {
          most = v;
          next = p;
        }
      }
      list.push(at(next));
    }
    const nearest = p => {
      let k = 0;
      for (let i = 1, v = far(p, list[0]); i < K; i++) {
        const t = far(p, list[i]);
        if (t < v) {
          v = t;
          k = i;
        }
      }
      return k;
    };
    for (let round = 0; round < 8; round++) {
      const sum = list.map(() => [0, 0, 0, 0]);
      for (const p of some) {
        const s = sum[nearest(p)];
        for (let c = 0; c < 3; c++) s[c] += d[4 * p + c];
        s[3]++;
      }
      list = list.map((c, i) => (sum[i][3] ? sum[i].slice(0, 3).map(v => v / sum[i][3]) : c));
    }
    return nearest;
  }

  // groupOf(p): group of a pixel. Returns the parameters of each group, ready for `misfit`.
  function learn(d, pixels, groupOf) {
    const sums = Array.from({ length: K }, () => new Float64Array(10));
    for (const p of pixels) {
      const s = sums[groupOf(p)],
        r = d[4 * p],
        g = d[4 * p + 1],
        b = d[4 * p + 2];
      s[0]++;
      s[1] += r;
      s[2] += g;
      s[3] += b;
      s[4] += r * r;
      s[5] += r * g;
      s[6] += r * b;
      s[7] += g * g;
      s[8] += g * b;
      s[9] += b * b;
    }
    const out = [];
    for (const s of sums) {
      const n = s[0];
      if (n < 1) continue;
      const m = [s[1] / n, s[2] / n, s[3] / n],
        SOFT = 4, // keeps flat colors from becoming infinitely narrow
        a = s[4] / n - m[0] * m[0] + SOFT,
        b = s[5] / n - m[0] * m[1],
        c = s[6] / n - m[0] * m[2],
        e = s[7] / n - m[1] * m[1] + SOFT,
        f = s[8] / n - m[1] * m[2],
        i = s[9] / n - m[2] * m[2] + SOFT;
      const A = e * i - f * f,
        B = c * f - b * i,
        C = b * f - c * e,
        det = a * A + b * B + c * C;
      out.push([
        ...m,
        A / det,
        (2 * B) / det,
        (2 * C) / det,
        (a * i - c * c) / det,
        (2 * (b * c - a * f)) / det,
        (a * e - b * b) / det,
        n / pixels.length / Math.sqrt(det),
      ]);
    }
    return out;
  }
  const density = (d, p, g) => {
    const r = d[4 * p] - g[0],
      e = d[4 * p + 1] - g[1],
      b = d[4 * p + 2] - g[2];
    return g[9] * Math.exp(-0.5 * (r * (g[3] * r + g[4] * e + g[5] * b) + e * (g[6] * e + g[7] * b) + g[8] * b * b));
  };
  const misfit = (d, p, model) => {
    let s = 0;
    for (const g of model) s += density(d, p, g);
    return -Math.log(s + 1e-30);
  };
  const likeliest = (d, p, model) => {
    let k = 0,
      v = -1;
    for (let i = 0; i < model.length; i++) {
      const t = density(d, p, model[i]);
      if (t > v) {
        v = t;
        k = i;
      }
    }
    return k;
  };

  const BACK = 0, // surely background
    FIGURE = 1, // surely figure
    OPEN = 2,
    GONE = 3; // background that was cut away before, so its color says nothing
  /* known: one of the values above for every pixel. bias: above 0, more counts as background.
   models: use these colors instead of learning them, for a fine pass over the edge.
   Returns { side: 1 for every pixel of the figure, model }, or null if there is no background to learn from. */
  function separate({ data: d, width: w, height: h }, known, bias, models) {
    const n = w * h,
      W = w + 2,
      N = W * (h + 2),
      steps = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1],
      dx = [-1, 0, 1, -1, 1, -1, 0, 1],
      dy = [-1, -1, -1, 0, 0, 1, 1, 1];
    const side = known.map(v => (v === FIGURE || v === OPEN ? 1 : 0)),
      isOpen = p => known[p] === OPEN;
    // Separating similar neighbors is expensive, a border along an edge is cheap
    const diff = (p, q) =>
      (d[4 * p] - d[4 * q]) ** 2 + (d[4 * p + 1] - d[4 * q + 1]) ** 2 + (d[4 * p + 2] - d[4 * q + 2]) ** 2;
    let sum = 0,
      count = 0;
    for (let y = 0; y < h - 1; y++)
      for (let x = 0; x < w - 1; x++) {
        const p = y * w + x;
        sum += diff(p, p + 1) + diff(p, p + w);
        count += 2;
      }
    const beta = 1 / Math.max(1e-3, (2 * sum) / count),
      STIFF = 50;
    const base = new Float32Array(8 * N),
      pull = new Float32Array(n); // links to pixels whose side is already known
    for (let p = 0; p < n; p++) {
      if (!isOpen(p)) continue;
      const x = p % w,
        y = (p / w) | 0;
      for (let k = 0; k < 8; k++) {
        const X = x + dx[k],
          Y = y + dy[k];
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const q = p + steps[k],
          v = (STIFF * Math.exp(-beta * diff(p, q))) / (dx[k] && dy[k] ? Math.SQRT2 : 1);
        if (!isOpen(q)) pull[p] += known[q] === FIGURE ? v : -v;
        else base[8 * ((y + 1) * W + x + 1) + k] = v;
      }
    }
    const open = [];
    for (let p = 0; p < n; p++) if (isOpen(p)) open.push(p);
    const sets = () => {
      const s = [[], []];
      for (let p = 0; p < n; p++) if (known[p] !== GONE) s[side[p]].push(p);
      return s;
    };
    let model = models;
    for (let round = 0; round < (models ? 1 : 6); round++) {
      if (!models) {
        const s = sets();
        if (s[0].length < 50) return null;
        if (s[1].length < 50) break;
        model = s.map((v, i) => learn(d, v, model ? p => likeliest(d, p, model[i]) : groupPixels(d, v)));
      }
      const gain = new Float32Array(N);
      for (const p of open)
        gain[(((p / w) | 0) + 1) * W + (p % w) + 1] = misfit(d, p, model[0]) - misfit(d, p, model[1]) + pull[p] - bias;
      const cut = minCut(W, gain, base.slice());
      let moved = 0;
      for (const p of open) {
        const v = cut[(((p / w) | 0) + 1) * W + (p % w) + 1];
        if (v !== side[p]) {
          side[p] = v;
          moved++;
        }
      }
      if (moved < 0.0005 * open.length) break;
    }
    return { side, model };
  }

  // Every pixel of the result is the average of the pixels it covers
  function shrink({ data: d, width: w, height: h }, W, H) {
    const data = new Uint8ClampedArray(4 * W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const s = [0, 0, 0],
          x1 = Math.max(Math.floor((x * w) / W) + 1, Math.floor(((x + 1) * w) / W)),
          y1 = Math.max(Math.floor((y * h) / H) + 1, Math.floor(((y + 1) * h) / H));
        let n = 0;
        for (let Y = Math.floor((y * h) / H); Y < y1; Y++)
          for (let X = Math.floor((x * w) / W); X < x1; X++, n++)
            for (let c = 0; c < 3; c++) s[c] += d[4 * (Y * w + X) + c];
        data.set([s[0] / n, s[1] / n, s[2] / n, 255], 4 * (y * W + x));
      }
    return { data, width: W, height: H };
  }

  /* The figure inside a rough loop (1 = inside), on any background. Everything outside the loop is background; with `all`,
   the loop is the whole picture and its border is. Colors are learned on a small copy, then the edge is found in full size.
   Returns a mask, or null if nothing was found. */
  function findFigure(img, loop, bias = 0, all = false) {
    const { width: w, height: h, gone } = img,
      s = Math.min(1, 360 / Math.max(w, h)),
      W = Math.max(8, Math.round(w * s)),
      H = Math.max(8, Math.round(h * s)),
      rim = Math.max(2, Math.round(0.01 * Math.max(W, H)));
    const known = new Uint8Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const p = Math.floor(((y + 0.5) * h) / H) * w + Math.floor(((x + 0.5) * w) / W),
          edge = all && (x < rim || y < rim || x >= W - rim || y >= H - rim);
        known[y * W + x] = gone?.[p] ? GONE : loop[p] && !edge ? OPEN : BACK;
      }
    const rough = separate(shrink(img, W, H), known, bias);
    if (!rough) return null;
    // Small pieces are background with colors like the figure, small holes the other way round
    const tidy = (m, w, h) => {
      for (const v of [1, 0]) {
        const { id, list } = regions(
            maskOf(m.length, i => m[i] === v),
            w,
            h,
          ),
          least = 0.004 * (v ? list.reduce((s, g) => Math.max(s, g ? g.n : 0), 0) : m.reduce((a, b) => a + b, 0));
        for (let i = 0; i < m.length; i++) if (id[i] && list[id[i]].n < least) m[i] = 1 - v;
      }
      return m;
    };
    const small = tidy(rough.side, W, H);
    if (!small.includes(1)) return null;
    // Fine pass: only pixels near the rough edge are still open
    const large = maskOf(w * h, i => {
      const x = Math.min(W - 1, Math.floor((((i % w) + 0.5) * W) / w)),
        y = Math.min(H - 1, Math.floor(((((i / w) | 0) + 0.5) * H) / h));
      return small[y * W + x];
    });
    const r2 = (1.5 / s + 1.5) ** 2,
      toIn = distance(large, w, h, 1),
      toOut = distance(large, w, h, 0),
      fine = large.map((v, i) =>
        gone?.[i] ? GONE : !loop[i] ? BACK : (v ? toOut[i] : toIn[i]) <= r2 ? OPEN : v ? FIGURE : BACK,
      );
    return tidy(separate(img, fine, bias, rough.model).side, w, h);
  }

  Object.assign(Core, { minCut, findFigure });
})();
