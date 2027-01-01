// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frank Beutell
// Contours to watertight 3D parts (base, relief, one more for each color).
// No page access (DOM), so it also runs in Node.js for the tests.
(() => {
  'use strict';
  const { flushLayers, placeMagnets } = Core;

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

  // Even-odd test of a point against all rings of a shape
  const contains = (rings, x, y) => {
    let on = false;
    for (const r of rings)
      for (let i = 0, j = r.length - 1; i < r.length; j = i++)
        if (r[i][1] > y !== r[j][1] > y && x < r[i][0] + ((y - r[i][1]) / (r[j][1] - r[i][1])) * (r[j][0] - r[i][0]))
          on = !on;
    return on;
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
   fills: { filament, x, y } for points inside the enclosed areas, in mm. Areas with filament 1 stay part of the base.
   o.colorHeight: how deep the colors reach into the base. Returns the parts as triangle meshes. */
  function buildParts(W, rings, o, fills = []) {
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
    const clean = c => M(CS.nonZero(c.toPolygons().filter(r => Math.abs(ringArea(r)) > 0.02)));
    // One flat shape per filament, without overlaps. They reach a little under the lines, so that no base color shows at the edges.
    const colorShapes = (relief, base, fills) => {
      const shapes = new Map(),
        under = Math.max(0, Math.min(0.25, o.minLine / 2 - 0.1));
      if (!fills.some(f => f.filament > 1)) return shapes;
      for (const hole of split(M(fill(relief).subtract(relief)))) {
        const b = hole.bounds(),
          rings = hole.toPolygons(),
          inside = f =>
            f.x > b.min[0] && f.x < b.max[0] && f.y > b.min[1] && f.y < b.max[1] && contains(rings, f.x, f.y),
          votes = new Map();
        // Thin lines can end differently here than in the picture, which joins or splits areas. So most points decide.
        for (const f of fills) if (inside(f)) votes.set(f.filament, (votes.get(f.filament) || 0) + 1);
        const [filament] = [...votes].sort((a, b) => b[1] - a[1])[0] || [1];
        if (filament > 1) shapes.set(filament, [...(shapes.get(filament) || []), ...rings]);
      }
      let used = null;
      const put = (f, c) => {
        if (used) c = M(c.subtract(used));
        used = used ? M(used.add(c)) : c;
        shapes.set(f, shapes.get(f) instanceof CS ? M(shapes.get(f).add(c)) : c);
      };
      const order = [...shapes.keys()].sort((a, b) => a - b);
      for (const f of order) put(f, M(M(offset(M(CS.evenOdd(shapes.get(f))), under).simplify(0.01)).intersect(base)));
      // Strips of base under thin lines would be too narrow to print, so a color next to them takes them over
      const rest = M(M(base.subtract(used)).intersect(relief)),
        thin = M(rest.subtract(offset(offset(rest, -0.2), 0.21)));
      if (!thin.isEmpty())
        for (const f of order) put(f, M(M(offset(shapes.get(f), 0.45).intersect(thin)).subtract(used)));
      for (const f of order) {
        const c = M(
          CS.nonZero(
            shapes
              .get(f)
              .toPolygons()
              .filter(r => Math.abs(ringArea(r)) > 0.02),
          ),
        );
        if (c.isEmpty()) shapes.delete(f);
        else shapes.set(f, c);
      }
      return shapes;
    };
    try {
      const raise = o.flat ? 0 : o.reliefHeight;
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

      // A bookmark has a thin strip below the motif. Behind openings it reaches up to where the base holds its whole width.
      let strip = null;
      if (o.bookmark) {
        const bb = base.bounds(),
          half = o.bookmarkWidth / 2,
          wide = bb.max[0] - bb.min[0],
          tall = bb.max[1] - bb.min[1],
          middle = moment(base)[1] / base.area(),
          bar = (x, from, to, r = half) => M(M(CS.square([2 * r, to - from], true)).translate([x, (from + to) / 2]));
        let best = [Infinity];
        for (let i = -10; i <= 10; i++) {
          const x = middle + (i * wide) / 40;
          for (let y = bb.min[1] + 1; y < bb.min[1] + 0.7 * tall; y += 1) {
            const score = y - bb.min[1] + 0.5 * Math.abs(x - middle);
            if (score >= best[0]) break;
            if (M(base.intersect(bar(x, y - 0.5, y + 0.5))).area() > 2 * half - 0.01) best = [score, x, y];
          }
        }
        const [, x = middle, y = bb.min[1] + tall / 3] = best,
          end = bb.min[1] - o.bookmarkLength,
          r = Math.min(half, 6),
          shape = M(
            M(offset(bar(x, end + r, y + 2 * r, half - r + 0.01), r)).intersect(bar(x, end - 1, y + 1, half + 1)),
          ),
          // Rounded corners where the strip leaves the motif, so that it does not break there
          round = M(offset(offset(M(base.add(shape)), 4), -4)).intersect(bar(x, end - 1, bb.min[1] + tall, half + 4));
        strip = clean(M(M(shape.add(M(round))).subtract(base)));
      }
      const stripHeight = strip ? Math.min(o.bookmarkHeight || o.baseHeight, o.baseHeight) : 0;

      let hang = null;
      if (o.loop > 0) {
        const r = o.loop / 2,
          body = strip ? M(base.add(strip)) : base,
          bb = body.bounds(),
          high = bb.max[1] - bb.min[1];
        // The part of the base in a narrow strip, across at height y or down at x
        const part = (w, h, x, y) => M(body.intersect(M(M(CS.square([w, h], true)).translate([x, y])))),
          across = y => part(bb.max[0] - bb.min[0] + 2, 0.4, (bb.min[0] + bb.max[0]) / 2, y),
          down = x => part(0.4, high + 2, x, (bb.min[1] + bb.max[1]) / 2);
        const place = (holes, loose = false) => {
          const all = d => M(CS.union(holes.map(([x, y]) => circle(r + d, x, y))));
          const whole = M(M(base.add(all(3))).subtract(all(0)));
          return {
            holes,
            loose,
            base: whole,
            strip: strip && M(M(strip.subtract(whole)).subtract(all(0))),
            relief: M(relief.subtract(all(0.8))),
          };
        };
        const mass = p => {
          const all = [
              [moment(p.base), o.baseHeight],
              [moment(p.relief), raise],
              ...(p.strip ? [[moment(p.strip), stripHeight]] : []),
            ],
            sum = k => all.reduce((s, [m, h]) => s + m[k] * h, 0);
          return [sum(1) / sum(0), sum(2) / sum(0)];
        };
        // Where the middle of a hole can be: a line around the outer edge, clockwise, starting next to a point
        const around = ([x, y]) => {
          const rings = offset(body, r - 0.5)
              .toPolygons()
              .filter(ring => ringArea(ring) > 0)
              .map(ring => samplePoints(ring, 4000).reverse()),
            dist = p => Math.hypot(p[0] - x, p[1] - y);
          let best = [Infinity];
          for (const ring of rings)
            ring.forEach((p, i) => {
              if (dist(p) < best[0]) best = [dist(p), ring, i];
            });
          return [...best[1].slice(best[2]), ...best[1].slice(0, best[2])];
        };
        const moves = [o.loopMove1 || 0, o.loopMove2 || 0],
          move = (p, by) => {
            if (!by) return p;
            const line = around(p);
            return line[Math.round((((by / 100) % 1) + 1) * line.length) % line.length];
          };
        if (o.loopSet === 'sides') {
          const middle = mass({ base, relief, strip })[1],
            level = y => {
              const c = across(y);
              if (c.isEmpty()) return null;
              const e = c.bounds();
              return { y, from: e.min[0], to: e.max[0] };
            };
          let at = null;
          if (o.loopLevel)
            at = level(Math.min(bb.max[1] - 0.3, Math.max(bb.min[1] + 0.3, bb.min[1] + (high * o.loopLevel) / 100)));
          else {
            // High up, so that the print cannot turn over, but where it is still wide, so that it does not swing
            let best = -1;
            for (let i = 0; i <= 40; i++) {
              const l = level(middle + (bb.max[1] - 0.3 - middle) * (0.1 + (0.9 * i) / 40)),
                score = l && (l.to - l.from) / (bb.max[0] - bb.min[0]) + (l.y - bb.min[1]) / high / 2;
              if (l && score > best) [at, best] = [l, score];
            }
          }
          if (at) {
            hang = place([move([at.from - r + 0.5, at.y], moves[0]), move([at.to + r - 0.5, at.y], moves[1])]);
            hang.level = Math.round(((at.y - bb.min[1]) / high) * 100);
          } else notes.push('There is no base at this height. Choose another “Height of the loops”.');
        } else {
          // Hangs straight when the center of mass is right below the hole. The loops have mass too, so this takes a few rounds.
          const line = (x, set) => {
            const c = down(x),
              e = c.isEmpty() ? bb : c.bounds(),
              holes = [[x, e.max[1] + r - 0.5]];
            if (set === 'chain') holes.push([x, e.min[1] - r + 0.5]);
            return place(holes, c.isEmpty());
          };
          hang = line((bb.min[0] + bb.max[0]) / 2, o.loopSet);
          for (let n = 0; n < 8; n++) {
            const x = mass(hang)[0];
            if (Math.abs(x - hang.holes[0][0]) < 0.01) break;
            hang = line(x, o.loopSet);
          }
          if (moves[0] || (hang.holes[1] && moves[1])) {
            const holes = [move(hang.holes[0], moves[0])];
            if (hang.holes[1]) {
              let low = hang.holes[1];
              if (moves[0]) {
                // The lower loop goes where a string through the center of mass leaves the print
                const [x, y] = holes[0],
                  m = mass(hang),
                  turn = Math.atan2(m[1] - y, m[0] - x);
                let best = Infinity;
                for (const p of around(low)) {
                  const off = Math.abs(
                      Math.atan2(
                        Math.sin(Math.atan2(p[1] - y, p[0] - x) - turn),
                        Math.cos(Math.atan2(p[1] - y, p[0] - x) - turn),
                      ),
                    ),
                    score = off * 100 - Math.hypot(p[0] - x, p[1] - y) / 100;
                  if (score < best) [best, low] = [score, p];
                }
              }
              holes.push(move(low, moves[1]));
            }
            hang = place(holes);
          }
        }
        if (hang) {
          const m = mass(hang),
            [p, q] = hang.holes;
          if (o.loopSet === 'sides') {
            if (q[0] - p[0] < 5)
              notes.push('The two loops are almost above each other. Move them apart along the edge.');
            else if (m[1] > p[1] + ((q[1] - p[1]) * (m[0] - p[0])) / (q[0] - p[0]) - 2)
              notes.push(
                'The hanging loops sit lower than the center of mass, so the picture would turn over. Raise “Height of the loops”.',
              );
          } else if (hang.loose)
            notes.push('The hanging loop may not be firmly attached to the base. Move it with “Move loop 1”.');
          else {
            const tilt = Math.round((Math.abs(Math.atan2(m[0] - p[0], p[1] - m[1])) * 180) / Math.PI);
            if (tilt > 90 || p[1] - m[1] < 2)
              notes.push(
                'The hanging loop sits lower than the center of mass, so the picture would turn over. Change “Move loop 1” or “Shape”.',
              );
            else if (tilt > 2)
              notes.push(
                `The picture will hang at an angle of about ${tilt}°. Reset “Move loop 1” to hang it straight.`,
              );
          }
          if (q && Math.hypot(q[0] - p[0], q[1] - p[1]) < 2 * r + 4)
            notes.push('The two loops overlap. Move them apart along the edge.');
          ({ base, relief, strip } = hang);
        }
      }

      // Colored areas replace the top of the base, so the surface between the lines stays flat
      const back = o.backHeight || 0,
        colored = o.colorHeight > 0 || back ? colorShapes(relief, base, fills) : new Map(),
        depth = Math.min(o.colorHeight || 0, o.baseHeight);
      // For a flat front and for the back: the lines lie in the surface as well, so the colors end at their edges
      const surface = new Map();
      if (o.flat || back) {
        const lines = M(relief.intersect(base));
        for (const [f, c] of colored) if (f !== 2) surface.set(f, clean(M(c.subtract(lines))));
        surface.set(2, colored.has(2) ? M(lines.add(colored.get(2))) : lines);
      }
      // Slices of the base from bottom to top, each with the shapes that replace the base there
      const front = o.flat ? surface : colored,
        through = back > 0 && back + depth > o.baseHeight - 1e-6,
        slices = (
          through
            ? [[0, o.baseHeight, surface]]
            : [
                [0, back, surface],
                [back, o.baseHeight - depth, new Map()],
                [o.baseHeight - depth, o.baseHeight, front],
              ]
        )
          // The strip of a bookmark lies on the print bed and is thinner than the base
          .flatMap(([from, to, shapes]) => {
            const at = o.flat ? o.baseHeight - stripHeight : stripHeight;
            return strip && at > from + 1e-6 && at < to - 1e-6
              ? [
                  [from, at, shapes],
                  [at, to, shapes],
                ]
              : [[from, to, shapes]];
          })
          .filter(([from, to]) => to - from > 1e-6);
      const slab = (c, from, to) => M(M(c.extrude(to - from)).translate([0, 0, from])),
        pile = list => (list.length === 1 ? list[0] : M(W.Manifold.union(list)));
      const layers = new Map([[1, []]]);
      for (const [from, to, shapes] of slices) {
        const inStrip = strip && (o.flat ? from > o.baseHeight - stripHeight - 1e-6 : to < stripHeight + 1e-6);
        let rest = inStrip ? M(base.add(strip)) : base;
        for (const [f, c] of shapes) {
          layers.set(f, [...(layers.get(f) || []), slab(c, from, to)]);
          rest = M(rest.subtract(c));
        }
        if (shapes.size) rest = clean(rest);
        if (!rest.isEmpty()) layers.get(1).push(slab(rest, from, to));
      }
      let base3 = layers.get(1).length ? pile(layers.get(1)) : null;
      layers.delete(1);
      const inlays = new Map([...layers].sort((a, b) => a[0] - b[0]).map(([f, list]) => [f, pile(list)]));
      let magnets = null;
      if (o.magnet > 0) {
        const r = o.magnet / 2 + 0.1,
          depth = Math.min(o.magnetThick + 0.1, o.baseHeight - 0.6),
          need = flushLayers(o.magnetThick, o.layerHeight, o.firstLayer);
        if (depth < 0.4) notes.push('The base is too thin for a magnet. Raise “Base” to at least 1 mm.');
        else {
          if (depth < o.magnetThick)
            notes.push(
              `The magnet pocket is only ${+depth.toFixed(1)} mm deep, so the magnet sticks out. ${need > o.mostLayers ? 'Choose a smaller “Magnet thickness” or a larger “Layer height”.' : `Set “Base” to ${need} layers to fit it flush.`}`,
            );
          // Points all over the base, and those with enough base around them for a magnet
          const bb = base.bounds(),
            inner = offset(base, -(r + 1.2)),
            room = inner.toPolygons(),
            rings = base.toPolygons(),
            step = Math.max(0.5, Math.sqrt(base.area() / 2000)),
            shape = [],
            free = room.flatMap(ring => samplePoints(ring, 200));
          for (let y = bb.min[1] + step / 2; y < bb.max[1]; y += step)
            for (let x = bb.min[0] + step / 2; x < bb.max[0]; x += step)
              if (contains(rings, x, y)) {
                shape.push([x, y]);
                if (contains(room, x, y)) free.push([x, y]);
              }
          magnets = placeMagnets(shape, free, (x, y) => contains(room, x, y), {
            n: o.magnetCount,
            d: o.magnet,
            h: o.magnetThick,
            grams: (base.area() * o.baseHeight + relief.area() * raise) * 0.00124,
            apart: 2 * r + 2,
          });
          magnets.depth = depth;
          const { spots, needed } = magnets,
            wanted = o.magnetCount || Math.min(12, needed);
          for (const [x, y] of spots) {
            const pocket = M(M(W.Manifold.cylinder(depth + 1, r, r, SEG)).translate([x, y, -1]));
            if (base3) base3 = M(base3.subtract(pocket));
            for (const [f, c] of inlays) inlays.set(f, M(c.subtract(pocket)));
          }
          if (!spots.length)
            notes.push(
              'There is no room for a magnet in the base. Choose a smaller “Magnet diameter” or a larger “Motif size, longest side”.',
            );
          else if (spots.length < wanted)
            notes.push(
              `Only ${spots.length === 1 ? '1 magnet fits' : spots.length + ' magnets fit'} into the base. ${needed > spots.length ? 'That may be too weak for this print. ' : ''}Try a smaller “Magnet diameter”, or a larger “Motif size, longest side”.`,
            );
          else if (needed > spots.length)
            notes.push(
              needed > 12
                ? 'These magnets are too weak for this print. Choose a larger “Magnet diameter” or “Magnet thickness”.'
                : `This print may slide down with ${spots.length === 1 ? '1 magnet' : spots.length + ' magnets'} of this size. Set “Number of magnets” to at least ${needed}, or choose a larger “Magnet diameter”.`,
            );
        }
      }
      let relief3 = raise ? slab(relief, o.baseHeight, o.baseHeight + raise) : null;
      if (inlays.has(2)) relief3 = relief3 ? M(relief3.add(inlays.get(2))) : inlays.get(2);
      inlays.delete(2);
      for (const [f, c] of inlays) if (c.isEmpty()) inlays.delete(f);
      for (const n of [base3, relief3, ...inlays.values()])
        if (n && n.status() !== 'NoError') throw new Error('Mesh error: ' + n.status());
      const mesh = n => {
        const g = n.getMesh(),
          k = g.numProp,
          v = new Float32Array((g.vertProperties.length / k) * 3);
        for (let i = 0; i < v.length / 3; i++) for (let j = 0; j < 3; j++) v[3 * i + j] = g.vertProperties[k * i + j];
        return { v, t: new Uint32Array(g.triVerts), volume: n.volume() };
      };
      b = (strip ? M(base.add(strip)) : base).bounds();
      // Every part becomes its own entry with its own filament in the slicer; preview and export follow the list
      const parts = [
        ...(base3 && !base3.isEmpty() ? [{ name: 'Base', filament: 1, ...mesh(base3) }] : []),
        { name: 'Relief', filament: 2, ...mesh(relief3) },
        ...[...inlays].map(([f, c]) => ({
          name: `Color ${f}${o.palette?.[f - 1] ? ' ' + o.palette[f - 1].toUpperCase() : ''}`,
          filament: f,
          ...mesh(c),
        })),
      ];
      return {
        parts,
        size: [b.max[0] - b.min[0], b.max[1] - b.min[1], o.baseHeight + raise],
        center: [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2],
        area: base.area(),
        // Filaments in each colored layer: below raised lines, and where the lines lie in the surface
        inks: depth ? colored.size + 1 : 1,
        surfaceInks: surface.size + 1,
        through,
        facedown: !!o.flat, // the 3MF lies on its front, so that the print bed makes it smooth
        hang: hang && hang.holes[0],
        loops: hang ? hang.holes : [],
        loopLevel: hang?.level || 0,
        magnets: magnets?.spots || [],
        magnet: magnets && { d: o.magnet, h: o.magnetThick, top: magnets.depth },
        notes,
      };
    } finally {
      for (const x of trash) x.delete();
    }
  }

  Object.assign(Core, { buildParts });
})();
