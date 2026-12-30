// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frank Beutell
// Magnets on the back: how many are needed and where they go.
// No page access (DOM), so it also runs in Node.js for the tests.
(() => {
  'use strict';
  const MOST = 12;

  /* Pull of a neodymium disc on thick bare steel in newtons, d and h in mm. Fitted to catalog values of N42 and N45 discs
   from 6 × 2 to 60 × 5 mm; the values per d² depend only on h / d. */
  const pull = (d, h) => 0.4 * d * d * (1 - Math.exp((-1.9 * h) / d));

  /* Weight in grams that one magnet keeps from sliding down. A painted fridge is slippery and thin: a magnet was measured to
   slide at about 4 % of its catalog pull. Half of that remains as a reserve for weaker magnets and for doors that slam. */
  const holds = (d, h) => ((0.02 * pull(d, h)) / 9.81) * 1000;

  // Fewest magnets that carry a print of `grams`; the magnets carry themselves, too
  const magnetsNeeded = (grams, d, h) => {
    const own = Math.PI * (d / 2) ** 2 * h * 0.0075;
    return Math.max(1, Math.ceil(grams / Math.max(0.01, holds(d, h) - own) - 0.05));
  };

  /* Spreads n magnets evenly (Lloyd's algorithm, centroidal Voronoi cells): every magnet moves to the middle of the part of
   the shape that is nearest to it, until nothing changes. So each one carries a similar share and no part is far from a magnet.
   shape: points all over the base, free: points where a magnet has room, fits: the same as a test, apart: smallest distance between two magnets.
   Returns { spots, reach }, with fewer spots if there is no room; reach is the longest way from the shape to a magnet. */
  function spread(shape, free, fits, n, apart) {
    const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2,
      mean = list => [0, 1].map(k => list.reduce((s, p) => s + p[k], 0) / list.length),
      nearest = (list, p, ok = () => true) => {
        let best = null,
          d = Infinity;
        for (const q of list) {
          const e = d2(p, q);
          if (e < d && ok(q)) {
            d = e;
            best = q;
          }
        }
        return best;
      };
    if (!shape.length || !free.length) return { spots: [], reach: Infinity };
    const mid = mean(shape),
      ys = shape.map(p => p[1]),
      tall = Math.max(...ys) - Math.min(...ys) || 1,
      extreme = f => free.reduce((a, b) => (f(b) > f(a) ? b : a));
    const measure = spots => {
      const cells = spots.map(() => []);
      let sum = 0,
        far = 0;
      for (const p of shape) {
        let k = 0,
          d = Infinity;
        for (let i = 0; i < spots.length; i++) {
          const e = d2(p, spots[i]);
          if (e < d) {
            d = e;
            k = i;
          }
        }
        cells[k].push(p);
        sum += d;
        far = Math.max(far, d);
      }
      // Among similar results the one with more magnets at the top wins, because a print tips away from the wall there
      return { cells, far, cost: sum * (1 - (0.1 * (mean(spots)[1] - mid[1])) / tall) };
    };
    let best = null;
    // The result depends on the start, so a few different ones compete
    for (const first of [nearest(free, mid), extreme(p => p[1]), extreme(p => -p[1]), extreme(p => p[0])]) {
      let spots = [first];
      const gap = free.map(p => d2(p, first));
      while (spots.length < n) {
        let k = 0;
        for (let i = 1; i < free.length; i++) if (gap[i] > gap[k]) k = i;
        if (gap[k] < apart * apart) break;
        spots.push(free[k]);
        for (let i = 0; i < free.length; i++) gap[i] = Math.min(gap[i], d2(free[i], free[k]));
      }
      for (let round = 0; ; round++) {
        const m = measure(spots);
        if (
          !best ||
          spots.length > best.spots.length ||
          (spots.length === best.spots.length && m.cost < best.cost - 1e-6)
        )
          best = { spots, cost: m.cost, reach: Math.sqrt(m.far) };
        if (round === 60) break;
        const next = spots.slice();
        for (let i = 0; i < spots.length; i++) {
          if (!m.cells[i].length) continue;
          const p = mean(m.cells[i]),
            clear = q => next.every((o, j) => j === i || d2(o, q) >= apart * apart);
          next[i] = fits(...p) && clear(p) ? p : nearest(free, p, clear) || next[i];
        }
        if (next.every((p, i) => d2(p, spots[i]) < 0.0025)) break;
        spots = next;
      }
    }
    return { spots: best.spots, reach: best.reach };
  }

  // Layers of the base that a magnet needs to sit flush, with 0.1 mm to spare and 0.6 mm of base above it
  const flushLayers = (thick, layerHeight, firstLayer) =>
    1 + Math.max(0, Math.ceil((thick + 0.7 - firstLayer) / layerHeight - 1e-6));

  /* n: number of magnets, 0 for automatic. Large prints get more than their weight needs, so that no corner is far from a
   magnet. Returns { spots, needed }. */
  function placeMagnets(shape, free, fits, { n, d, h, grams, apart }) {
    const needed = magnetsNeeded(grams, d, h);
    if (n) return { ...spread(shape, free, fits, n, apart), needed };
    let k = Math.min(MOST, needed),
      at = spread(shape, free, fits, k, apart);
    while (k < Math.max(4, needed) && at.spots.length === k && at.reach > 60 + 2 * d)
      at = spread(shape, free, fits, ++k, apart);
    return { ...at, needed };
  }

  Object.assign(Core, { flushLayers, magnetsNeeded, placeMagnets, pull });
})();
