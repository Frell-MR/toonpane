// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frell-MR and contributors
// Smooths jagged lines along their center, so that they keep their width.
// No page access (DOM), so it also runs in Node.js for the tests.
(() => {
  'use strict';
  const { distance, maskOf, boxBlur, skeleton } = Core;

  /* Center lines (one pixel wide) as a graph: `ends` are line ends and junctions, `edges` the pixel paths between them.
   A diagonal step counts only where no straight step leads there, so that corners are no junctions. */
  function graphOf(s, w) {
    const next = p => {
      const n = s[p - w],
        e = s[p + 1],
        o = s[p + w],
        q = s[p - 1],
        r = [];
      if (n) r.push(p - w);
      if (e) r.push(p + 1);
      if (o) r.push(p + w);
      if (q) r.push(p - 1);
      if (!n && !e && s[p - w + 1]) r.push(p - w + 1);
      if (!o && !e && s[p + w + 1]) r.push(p + w + 1);
      if (!o && !q && s[p + w - 1]) r.push(p + w - 1);
      if (!n && !q && s[p - w - 1]) r.push(p - w - 1);
      return r;
    };
    const near = new Map(),
      ends = new Map(),
      edges = [],
      used = new Set();
    for (let p = w; p < s.length - w; p++)
      if (s[p]) {
        const r = next(p);
        near.set(p, r);
        if (r.length !== 2) ends.set(p, r.length);
      }
    const walk = (a, b) => {
      const path = [a, b];
      while (!ends.has(path[path.length - 1])) {
        const p = path[path.length - 1],
          q = near.get(p).find(v => v !== path[path.length - 2]);
        if (q === undefined) break;
        path.push(q);
        if (q === a) break;
      }
      return path;
    };
    const add = path => {
      for (let i = 1; i < path.length - 1; i++) used.add(path[i]);
      edges.push(path);
    };
    for (const p of ends.keys()) for (const q of near.get(p)) if (ends.has(q) ? p < q : !used.has(q)) add(walk(p, q));
    for (const [p, r] of near)
      if (!used.has(p) && !ends.has(p)) {
        const path = walk(p, r[0]);
        used.add(p);
        add(path);
      } // closed rings
    return { ends, edges };
  }

  /* Local quadratic regression with a bell-shaped weight along the line (as PAEK in cartography). Unlike an average
   it follows curves instead of shrinking them. Values after x and y, such as the width, are averaged. `reach` is the length that shapes each point, in pixels. */
  function smoothPath(pts, reach, closed) {
    const n = pts.length,
      at = new Float64Array(n),
      s = reach / 4;
    for (let i = 1; i < n; i++) at[i] = at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const total = at[n - 1] + (closed ? Math.hypot(pts[0][0] - pts[n - 1][0], pts[0][1] - pts[n - 1][1]) : 0),
      dim = pts[0].length,
      out = [];
    const sigma = Math.min(s, total / (closed ? 6 : 3)) || 1;
    for (let i = 0; i < n; i++) {
      const m = [0, 0, 0, 0, 0],
        v = Array.from({ length: dim }, () => [0, 0, 0]);
      const take = (j, d) => {
        const t = d / sigma,
          k = Math.exp((-t * t) / 2),
          t2 = t * t;
        m[0] += k;
        m[1] += k * t;
        m[2] += k * t2;
        m[3] += k * t2 * t;
        m[4] += k * t2 * t2;
        for (let c = 0; c < dim; c++) {
          const x = pts[j][c] * k;
          v[c][0] += x;
          v[c][1] += x * t;
          v[c][2] += x * t2;
        }
      };
      for (let j = i, lap = 0, c = 0; c < n; c++) {
        const d = at[j] + lap - at[i];
        if (d > 3 * sigma) break;
        take(j, d);
        if (++j === n) {
          if (!closed) break;
          j = 0;
          lap += total;
        }
      }
      for (let j = i - 1, lap = 0, c = 0; c < n; c++) {
        if (j < 0) {
          if (!closed) break;
          j = n - 1;
          lap -= total;
        }
        const d = at[j] + lap - at[i];
        if (d < -3 * sigma) break;
        take(j, d);
        j--;
      }
      const [a, b, c, d, e] = m,
        det = a * (c * e - d * d) - b * (b * e - c * d) + c * (b * d - c * c);
      out.push(
        v.map(([x, y, z], k) =>
          k < 2 && Math.abs(det) > 1e-9 * a * a * a
            ? (x * (c * e - d * d) - b * (y * e - d * z) + c * (y * d - c * z)) / det
            : x / a,
        ),
      );
    }
    return out;
  }

  // Redraws the lines of m with bends shorter than about `mm` smoothed away; solid areas get a smooth edge.
  function smoothLines(m, w, h, mm, ppm) {
    const n = w * h,
      reach = 2 * mm * ppm,
      thick = 1.4 * ppm,
      inside = distance(m, w, h, 0);
    const s = skeleton(m.slice(), w, h),
      r = p => Math.sqrt(inside[p]);
    const length = e => {
      let l = 0;
      for (let i = 1; i < e.length; i++)
        l += Math.abs(e[i] - e[i - 1]) === 1 || Math.abs(e[i] - e[i - 1]) === w ? 1 : 1.414;
      return l;
    };
    // Short side branches are the tips of jags
    for (let k = 0; k < 3; k++) {
      const { ends, edges } = graphOf(s, w);
      let cut = 0;
      for (const e of edges) {
        const a = e[0],
          b = e[e.length - 1],
          fa = ends.get(a) === 1,
          fb = ends.get(b) === 1;
        if (fa === fb) continue;
        const root = fa ? b : a;
        if (length(e) > r(root) + 0.6 * mm * ppm) continue;
        for (const p of e) if (p !== root) s[p] = 0;
        cut++;
      }
      if (!cut) break;
      skeleton(s, w, h);
    }
    const { ends, edges } = graphOf(s, w);
    // Junctions closer together than the line is wide are one junction
    const parent = new Map([...ends.keys()].map(p => [p, p])),
      find = p => {
        while (parent.get(p) !== p) p = parent.get(p);
        return p;
      };
    const lines = [];
    for (const e of edges) {
      const a = e[0],
        b = e[e.length - 1];
      if (ends.get(a) > 2 && ends.get(b) > 2 && length(e) <= Math.max(3, 1.2 * r(a))) parent.set(find(a), find(b));
      else lines.push(e);
    }
    // At every junction the two straightest branches form one line, the others end there
    const joint = new Map(),
      dir = (e, back) => {
        const k = Math.min(e.length - 1, Math.round(0.8 * mm * ppm) + 3),
          a = back ? e[e.length - 1] : e[0],
          b = back ? e[e.length - 1 - k] : e[k];
        return Math.atan2(((b / w) | 0) - ((a / w) | 0), (b % w) - (a % w));
      };
    lines.forEach((e, i) => {
      for (const back of [false, true]) {
        const p = back ? e[e.length - 1] : e[0];
        if (!ends.has(p) || ends.get(p) < 3) continue;
        const g = find(p);
        if (!joint.has(g)) joint.set(g, []);
        joint.get(g).push({ i, back, a: dir(e, back) });
      }
    });
    const link = new Map(),
      key = (i, back) => 2 * i + (back ? 1 : 0);
    for (const list of joint.values()) {
      let free = [...list];
      while (free.length > 1) {
        let best = null;
        for (const a of free)
          for (const b of free)
            if (a !== b && a.i !== b.i) {
              const t = Math.abs(
                Math.PI - Math.abs(((((a.a - b.a) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI),
              );
              if (!best || t < best.t) best = { t, a, b };
            }
        if (!best || best.t > 0.9) break;
        link.set(key(best.a.i, best.a.back), key(best.b.i, best.b.back));
        link.set(key(best.b.i, best.b.back), key(best.a.i, best.a.back));
        free = free.filter(x => x !== best.a && x !== best.b);
      }
    }
    const seen = new Set(),
      chains = [];
    const chain = (i, back) => {
      // starts at one end of line i and follows the links
      const pts = [];
      let k = i,
        b = back,
        closed = false;
      for (;;) {
        if (seen.has(k)) {
          closed = k === i;
          break;
        }
        seen.add(k);
        const e = b ? [...lines[k]].reverse() : lines[k];
        for (const p of e) if (pts[pts.length - 1] !== p) pts.push(p);
        const n = link.get(key(k, !b));
        if (n === undefined) break;
        k = n >> 1;
        b = !!(n & 1);
      }
      return { pts, closed };
    };
    lines.forEach((e, i) => {
      for (const back of [false, true]) if (!seen.has(i) && !link.has(key(i, back))) chains.push(chain(i, back));
    });
    lines.forEach((e, i) => {
      if (!seen.has(i)) chains.push(chain(i, false));
    });
    const out = new Uint8Array(n),
      moved = new Map();
    const disc = (x, y, q) => {
      for (let Y = Math.max(0, Math.ceil(y - q)); Y <= Math.min(h - 1, y + q); Y++) {
        const d = Math.sqrt(q * q - (Y - y) ** 2);
        for (let X = Math.max(0, Math.ceil(x - d)); X <= Math.min(w - 1, x + d); X++) out[Y * w + X] = 1;
      }
    };
    const done = chains.map(({ pts, closed }) => {
      if (pts[0] === pts[pts.length - 1] && pts.length > 2) {
        closed = closed || !ends.has(pts[0]);
        if (closed) pts.pop();
      }
      const q = smoothPath(
        pts.map(p => [p % w, (p / w) | 0, Math.min(r(p), thick) - 0.25]),
        reach,
        closed,
      );
      pts.forEach((p, i) => {
        if (ends.has(p) && (closed || (i && i < pts.length - 1))) moved.set(find(p), q[i]);
      });
      return { pts, q, closed };
    });
    for (const { pts, q, closed } of done) {
      if (!closed)
        for (const end of [0, pts.length - 1]) {
          // branches follow the line they end at
          const p = pts[end];
          if (!ends.has(p) || ends.get(p) < 3) continue;
          const to = moved.get(find(p)) || [find(p) % w, (find(p) / w) | 0],
            dx = to[0] - q[end][0],
            dy = to[1] - q[end][1],
            span = Math.min(pts.length - 1, reach / 2) || 1;
          for (let i = 0; i < pts.length; i++) {
            const t = 1 - Math.abs(i - end) / span;
            if (t > 0) {
              const f = t * t * (3 - 2 * t);
              q[i][0] += dx * f;
              q[i][1] += dy * f;
            }
          }
        }
      for (let i = 0; i < q.length; i++) {
        const a = q[i],
          b = q[i + 1] || (closed ? q[0] : a),
          k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
        for (let j = 0; j < k; j++)
          disc(a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k, Math.max(0.6, a[2]));
      }
    }
    for (const [p, d] of ends) if (!d) disc(p % w, (p / w) | 0, Math.min(r(p), thick)); // dots
    // Solid areas: what a disc wider than a line fits into
    const deep = maskOf(n, i => inside[i] > thick * thick);
    if (deep.includes(1)) {
      const to = distance(deep, w, h, 1),
        k = Math.max(1, Math.round((Math.min(mm, 2) * ppm) / 4)),
        f = boxBlur(
          boxBlur(
            Float32Array.from(to, d => (d <= thick * thick ? 1 : 0)),
            w,
            h,
            k,
          ),
          w,
          h,
          k,
        );
      for (let i = 0; i < n; i++) if (f[i] >= 0.5) out[i] = 1;
    }
    m.set(out);
  }

  Object.assign(Core, { smoothPath, smoothLines });
})();
