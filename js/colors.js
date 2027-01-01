// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frank Beutell
// Which filament each enclosed area gets.
// No page access (DOM), so it also runs in Node.js for the tests.
(() => {
  'use strict';
  const { areaAt } = Core;

  const toRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const toHex = rgb => '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  // Oklab (Ottosson 2020): distances match how different two colors look
  const toLab = rgb => {
    const [r, g, b] = rgb.map(v => (v <= 10.31 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4)),
      l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
      m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
      s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  };
  const far = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

  /* What counts as white in the picture, or null if white is white. Warmly lit pictures have a cream-colored shirt where a
   white one is meant, which is then closer to the skin than to white. The brightest spots show the tint. */
  function whitePoint(img) {
    const light = new Uint32Array(766),
      n = img.data.length / 4,
      sum = i => img.data[i] + img.data[i + 1] + img.data[i + 2];
    for (let i = 0; i < 4 * n; i += 4) light[sum(i)]++;
    let limit = 765;
    for (let s = 0; limit > 0 && (s += light[limit]) < n * 0.02;) limit--;
    const mean = [0, 0, 0];
    let count = 0;
    for (let i = 0; i < 4 * n; i += 4)
      if (sum(i) >= limit) {
        count++;
        for (let c = 0; c < 3; c++) mean[c] += img.data[i + c];
      }
    const rgb = mean.map(v => v / count),
      [l, a, b] = toLab(rgb),
      tint = Math.hypot(a, b);
    return l > 0.85 && tint > 0.012 && tint < 0.045 ? rgb : null;
  }
  const linear = v => (v <= 10.31 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4),
    untint = (rgb, white) =>
      rgb.map((v, i) => {
        const x = Math.min(1, linear(v) / linear(white[i]));
        return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
      });

  // Whether two colors are clearly different, not only light and shadow
  const unlike = (a, b) => far(toLab(a), toLab(b)) > 0.12 ** 2;

  // Color of every area in the picture: the median of its pixels, so that specks and soft edges do not count
  function areaColors(img, { areas, w, pad }) {
    const n = areas.list.length,
      hist = new Uint32Array(n * 768),
      count = new Uint32Array(n);
    for (let y = 0; y < img.height; y++)
      for (let x = 0; x < img.width; x++) {
        const k = areas.id[(y + pad) * w + x + pad] - 1;
        if (k < 0) continue;
        const p = 4 * (y * img.width + x);
        count[k]++;
        for (let c = 0; c < 3; c++) hist[768 * k + 256 * c + img.data[p + c]]++;
      }
    return areas.list.map((_, k) =>
      [0, 1, 2].map(c => {
        if (!count[k]) return 255;
        let v = 0;
        for (let s = 0; (s += hist[768 * k + 256 * c + v]) < count[k] / 2;) v++;
        return v;
      }),
    );
  }

  const SAME = 0.03 ** 2, // differences that are hard to see
    NEAR_WHITE = 0.08 ** 2; // the tint of a picture is only an estimate

  /* Groups the colors of the areas into at most `free` new ones. Colors close to a fixed one (base, relief) use that one.
   Ward's method: always join the two groups where it changes the picture least. The new groups are numbered so that one more
   filament only splits a group and all others keep their number. */
  function groupColors(colors, sizes, fixed, free, limit = [SAME, SAME]) {
    const groups = fixed.map(rgb => ({ rgb, lab: toLab(rgb), weight: Infinity, members: [] }));
    const join = (a, b) => {
      if (a.weight < Infinity) {
        const s = a.weight + b.weight;
        a.rgb = a.rgb.map((v, i) => (v * a.weight + b.rgb[i] * b.weight) / s);
        a.lab = a.lab.map((v, i) => (v * a.weight + b.lab[i] * b.weight) / s);
        a.weight = s;
      }
      a.members.push(...b.members);
    };
    // The root keeps small but striking areas, such as a red nose, from disappearing in a large neighbor color
    const order = colors.map((_, k) => k).sort((a, b) => sizes[b] - sizes[a]);
    for (const k of order) {
      const one = { rgb: colors[k], lab: toLab(colors[k]), weight: Math.sqrt(sizes[k]), members: [k] },
        near = groups.find((g, i) => far(g.lab, one.lab) < (limit[i] ?? SAME));
      if (near) join(near, one);
      else groups.push(one);
    }
    const joinClosest = () => {
      let best = [Infinity];
      for (let j = fixed.length; j < groups.length; j++)
        for (let i = 0; i < j; i++) {
          const a = groups[i],
            b = groups[j],
            weight = a.weight === Infinity ? b.weight : (a.weight * b.weight) / (a.weight + b.weight),
            cost = weight * far(a.lab, b.lab);
          if (cost < best[0]) best = [cost, i, j];
        }
      const gone = groups.splice(best[2], 1)[0];
      join(groups[best[1]], gone);
      return gone;
    };
    while (groups.length > fixed.length + free) joinClosest();
    // Small areas were joined early, perhaps with a neighbor color that went another way: each takes the closest group now
    const fresh = groups.slice(fixed.length),
      moved = fresh.map(() => []);
    for (const g of fresh)
      for (const k of g.members) {
        const lab = toLab(colors[k]),
          d = fresh.map(f => far(f.lab, lab));
        moved[d.indexOf(Math.min(...d))].push(k);
      }
    if (moved.every(m => m.length)) fresh.forEach((g, i) => (g.members = moved[i]));
    // Joining goes on to the end to find the order: what would disappear last comes first
    const result = groups.map(g => ({ ...g, members: [...g.members] })),
      place = new Map(groups.map((g, i) => [g, i])),
      numbered = [];
    while (groups.length > fixed.length) numbered.unshift(result[place.get(joinClosest())]);
    return [...result.slice(0, fixed.length), ...numbered];
  }

  /* Filament number of every area, and the colors suggested for filaments 3 and up (fewer if the picture has fewer).
   o.palette: colors of all filaments. o.colorMatch 'picture' finds new colors, 'filaments' uses the nearest in the palette.
   `paint`: areas colored by hand, { filament, x, y } in pixels; they win. */
  function colorAreas(img, relief, o, paint = []) {
    const { areas, w, h, ppm } = relief,
      n = areas.list.length,
      filament = new Uint8Array(n).fill(1);
    let suggested = [];
    if (n && o.palette.length > 2) {
      const palette = o.palette.map(toRgb),
        white = o.white,
        colors = areaColors(img, relief).map(c => (white ? untint(c, white) : c)),
        light = palette.slice(0, 2).map(c => (white && Math.min(...c) > 235 ? NEAR_WHITE : SAME));
      if (o.colorMatch === 'filaments') {
        const labs = palette.map(toLab);
        colors.forEach((c, k) => {
          const lab = toLab(c),
            d = labs.map(v => far(v, lab));
          filament[k] = d.indexOf(Math.min(...d)) + 1;
        });
      } else {
        const groups = groupColors(
          colors,
          areas.list.map(g => g.n),
          palette.slice(0, 2),
          palette.length - 2,
          light,
        );
        groups.forEach((g, i) => {
          for (const k of g.members) filament[k] = i + 1;
        });
        suggested = groups.slice(2).map(g => toHex(g.rgb));
      }
    }
    for (const p of paint) {
      const g = p.filament <= o.palette.length && areaAt(areas, w, h, p.x, p.y, ppm);
      if (g) filament[g.k - 1] = p.filament;
    }
    // Points inside the areas in mm, for the 3D model: the middle of each area and a grid
    const fills = [],
      add = (k, x, y) => fills.push({ filament: filament[k], x: (x - (w - 1) / 2) / ppm, y: ((h - 1) / 2 - y) / ppm }),
      step = Math.max(1, Math.round(ppm * 0.8));
    areas.list.forEach((g, k) => add(k, g.x, g.y));
    if (filament.some(f => f > 1))
      for (let y = step >> 1; y < h; y += step)
        for (let x = step >> 1; x < w; x += step) {
          const k = areas.id[y * w + x];
          if (k) add(k - 1, x, y);
        }
    return { filament, suggested, fills };
  }

  Object.assign(Core, { colorAreas, whitePoint, unlike });
})();
