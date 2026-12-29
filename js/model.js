// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frell-MR and contributors
// Contours to watertight 3D parts (base, relief).
// No page access (DOM), so it also runs in Node.js for the tests.
(() => {
  'use strict';

  const ringArea = r => {
    let s = 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
    return s / 2;
  };

  // Area of a cross section and its center of mass times area
  const moment = c => {
    let a = 0,
      x = 0,
      y = 0;
    for (const r of c.toPolygons())
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const k = r[j][0] * r[i][1] - r[i][0] * r[j][1];
        a += k / 2;
        x += (k * (r[j][0] + r[i][0])) / 6;
        y += (k * (r[j][1] + r[i][1])) / 6;
      }
    return [a, x, y];
  };

  // Outer ring as evenly spaced points, at most `max` of them.
  function samplePoints(poly, max) {
    let len = 0;
    const out = [],
      seg = poly.map((a, i) => {
        const b = poly[(i + 1) % poly.length],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        len += l;
        return [a, b, l];
      });
    const step = Math.max(0.4, len / max);
    for (const [a, b, l] of seg)
      for (let k = 0, n = Math.max(1, Math.round(l / step)); k < n; k++)
        out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    return out;
  }

  // Shortest connections that join all pieces (minimum spanning tree): [[from, to], ...]
  function shortestLinks(pieces) {
    const done = [0],
      open = pieces.map((_, i) => i).slice(1),
      links = [];
    const best = open.map(() => [Infinity]);
    const update = k =>
      open.forEach((o, i) => {
        for (const a of pieces[k])
          for (const b of pieces[o]) {
            const d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
            if (d < best[i][0]) best[i] = [d, a, b];
          }
      });
    update(0);
    while (open.length) {
      let i = 0;
      for (let j = 1; j < open.length; j++) if (best[j][0] < best[i][0]) i = j;
      links.push([best[i][1], best[i][2]]);
      const k = open.splice(i, 1)[0];
      best.splice(i, 1);
      done.push(k);
      update(k);
    }
    return links;
  }

  /* W: loaded manifold library. o.margin: mm around the lines, or 'flush' for a base that ends exactly at the relief.
   Returns the parts (base, relief) as triangle meshes. */
  function buildParts(W, rings, o) {
    const trash = new Set(),
      M = x => (trash.add(x), x),
      CS = W.CrossSection,
      SEG = 48,
      notes = [];
    const circle = (r, x = 0, y = 0) => M(M(CS.circle(r, SEG)).translate([x, y]));
    // Fill holes and drop tiny slivers left over from offsetting
    const fill = c => M(CS.nonZero(c.toPolygons().filter(r => ringArea(r) > 0.5)));
    const offset = (c, d) => (d ? M(c.offset(d, 'Round', 2, SEG)) : c);
    const split = c => c.decompose().map(M);
    try {
      let relief = M(M(CS.evenOdd(rings)).simplify(0.02));
      if (relief.isEmpty()) return null;
      let b = relief.bounds(),
        base;
      const flush = o.margin === 'flush' && o.shape === 'silhouette',
        mg = o.margin === 'flush' ? 0 : o.margin;
      const mid = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2];
      if (o.shape === 'silhouette') {
        base = offset(fill(relief), mg);
        if (!flush && o.bays) base = fill(offset(offset(base, o.bays), -o.bays));
        const pieces = split(base);
        if (pieces.length > 1 && o.connect) {
          const max = Math.max(24, Math.min(240, Math.round(6000 / pieces.length)));
          const outer = pieces.map(p => samplePoints(p.toPolygons().sort((x, y) => ringArea(y) - ringArea(x))[0], max));
          for (const [p, q] of shortestLinks(outer)) {
            const len = Math.hypot(q[0] - p[0], q[1] - p[1]),
              into = Math.min(1.5, o.bridge / 2);
            const bar = M(
              M(
                M(CS.square([len + 2 * into, o.bridge], true)).rotate(
                  (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI,
                ),
              ).translate([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]),
            );
            base = M(base.add(bar));
          }
          if (!flush && o.bays) base = fill(offset(offset(base, o.bays), -o.bays));
          else base = fill(base);
          notes.push(`The motif has ${pieces.length} separate parts. Bridges in the base hold them together.`);
        } else if (pieces.length > 1)
          notes.push(
            `The base consists of ${pieces.length} loose pieces. Turn on “Connect loose parts” to print it in one piece.`,
          );
      } else if (o.shape === 'rectangle') {
        const r = Math.min(4, mg + 1),
          x = b.max[0] - b.min[0] + 2 * (mg - r),
          y = b.max[1] - b.min[1] + 2 * (mg - r);
        base = offset(M(M(CS.square([Math.max(0.1, x), Math.max(0.1, y)], true)).translate(mid)), r);
        base = M(base.add(relief));
      } else {
        let r = 0;
        for (const ring of relief.toPolygons())
          for (const [x, y] of ring) r = Math.max(r, Math.hypot(x - mid[0], y - mid[1]));
        base = M(M(CS.circle(r + mg + 0.05, 160)).translate(mid));
      }
      if (!flush) base = M(base.simplify(0.02));

      let hang = null;
      if (o.loop > 0) {
        const bb = base.bounds(),
          r = o.loop / 2;
        const place = x => {
          const column = M(
            base.intersect(
              M(M(CS.square([0.4, bb.max[1] - bb.min[1] + 2], true)).translate([x, (bb.min[1] + bb.max[1]) / 2])),
            ),
          );
          const y = (column.isEmpty() ? bb.max[1] : column.bounds().max[1]) + r - 0.5;
          return {
            x,
            y,
            loose: column.isEmpty(),
            base: M(M(base.add(circle(r + 3, x, y))).subtract(circle(r, x, y))),
            relief: M(relief.subtract(circle(r + 0.8, x, y))),
          };
        };
        // Hangs straight when the center of mass is right below the hole. The loop has mass too, so this takes a few rounds.
        const mass = p => {
          const a = moment(p.base),
            c = moment(p.relief),
            m = a[0] * o.baseHeight + c[0] * o.reliefHeight;
          return [1, 2].map(k => (a[k] * o.baseHeight + c[k] * o.reliefHeight) / m);
        };
        hang = place((bb.min[0] + bb.max[0]) / 2);
        for (let n = 0; o.loopPlace === 'balanced' && n < 8; n++) {
          const x = mass(hang)[0];
          if (Math.abs(x - hang.x) < 0.01) break;
          hang = place(x);
        }
        ({ base, relief } = hang);
        if (hang.loose)
          notes.push('The hanging loop may not be firmly attached to the base. Try the other “Loop position”.');
        else if (o.loopPlace === 'balanced' && mass(hang)[1] > hang.y - 2)
          notes.push(
            'The hanging loop sits lower than the center of mass, so the picture would turn over. Try the other “Loop position” or another “Shape”.',
          );
      }

      let base3 = M(base.extrude(o.baseHeight));
      if (o.magnet > 0) {
        const r = o.magnet / 2 + 0.1,
          depth = Math.min(o.magnetThick + 0.1, o.baseHeight - 0.6);
        if (depth < 0.4) notes.push('The base is too thin for a magnet pocket. It needs at least 1 mm.');
        else {
          if (depth < o.magnetThick)
            notes.push(
              `The magnet pocket is only ${+depth.toFixed(1)} mm deep, so the magnet sticks out. Add base layers to fit it flush.`,
            );
          const bb = base.bounds(),
            fits = ([x, y]) => M(circle(r + 1.2, x, y).subtract(base)).area() < 0.01;
          let spot = [(bb.min[0] + bb.max[0]) / 2, (bb.min[1] + bb.max[1]) / 2];
          if (!fits(spot)) {
            // look for the widest place of the base
            let lo = 0,
              hi = Math.max(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1]) / 2,
              core = null;
            for (let i = 0; i < 14; i++) {
              const t = (lo + hi) / 2,
                c = offset(base, -t);
              if (c.isEmpty()) hi = t;
              else {
                lo = t;
                core = c;
              }
            }
            if (core) {
              const k = split(core)[0].bounds();
              spot = [(k.min[0] + k.max[0]) / 2, (k.min[1] + k.max[1]) / 2];
            }
          }
          if (fits(spot))
            base3 = M(
              base3.subtract(M(M(W.Manifold.cylinder(depth + 1, r, r, SEG)).translate([spot[0], spot[1], -1]))),
            );
          else notes.push('There is no room for the magnet in the base.');
        }
      }
      const relief3 = M(M(relief.extrude(o.reliefHeight)).translate([0, 0, o.baseHeight]));
      for (const n of [base3, relief3]) if (n.status() !== 'NoError') throw new Error('Mesh error: ' + n.status());
      const mesh = n => {
        const g = n.getMesh(),
          k = g.numProp,
          v = new Float32Array((g.vertProperties.length / k) * 3);
        for (let i = 0; i < v.length / 3; i++) for (let j = 0; j < 3; j++) v[3 * i + j] = g.vertProperties[k * i + j];
        return { v, t: new Uint32Array(g.triVerts), volume: n.volume() };
      };
      b = base.bounds();
      // Every part becomes its own entry with its own filament in the slicer. More parts, such as
      // colored areas, can be appended here; preview and export follow the list.
      const parts = [
        { name: 'Base', filament: 1, ...mesh(base3) },
        { name: 'Relief', filament: 2, ...mesh(relief3) },
      ];
      return {
        parts,
        size: [b.max[0] - b.min[0], b.max[1] - b.min[1], o.baseHeight + o.reliefHeight],
        center: [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2],
        area: base.area(),
        hang: hang && [hang.x, hang.y],
        notes,
      };
    } finally {
      for (const x of trash) x.delete();
    }
  }

  Object.assign(Core, { buildParts });
})();
