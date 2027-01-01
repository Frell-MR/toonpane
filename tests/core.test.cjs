// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frank Beutell
// node tests/core.test.cjs - runs synthetic images through the whole pipeline
const assert = require('node:assert'),
  fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm'),
  zlib = require('node:zlib');
// Same files in the same order as the page, without those that need the page itself
const root = path.join(__dirname, '..'),
  page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const files = [...page.matchAll(/<script src="([^"?]+)/g)].map(m => m[1]).filter(f => !/(viewer|main)\.js$/.test(f));
for (const f of files) vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
const image = (w, h, f) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = f(x, y) ? 0 : 255;
      data.set([v, v, v, 255], 4 * (y * w + x));
    }
  return { data, width: w, height: h };
};
const items = OPTIONS.flatMap(g => g.items),
  defaults = Object.fromEntries(items.map(i => [i.id, i.value]));
const O = { ...defaults, sensitivity: null, outline: false, baseHeight: 2, reliefHeight: 1, loop: 0, magnet: 0 },
  OUT = { ...O, outline: true };
const watertight = ({ v, t }) => {
  const e = new Set();
  for (let i = 0; i < t.length; i += 3)
    for (let j = 0; j < 3; j++) {
      const k = t[i + j] + '_' + t[i + ((j + 1) % 3)];
      assert(!e.has(k), 'duplicate edge');
      e.add(k);
    }
  for (const k of e) assert(e.has(k.split('_').reverse().join('_')), 'open edge');
};
// Files in a ZIP as text
const unzip = b => {
  const files = {};
  for (let p = 0; b.readUInt32LE(p) === 0x04034b50;) {
    const size = b.readUInt32LE(p + 18),
      start = p + 30 + b.readUInt16LE(p + 26),
      data = b.subarray(start, start + size);
    files[b.toString('utf8', p + 30, start)] = (b.readUInt16LE(p + 8) ? zlib.inflateRawSync(data) : data).toString();
    p = start + size;
  }
  return files;
};
const ring = (cx, cy, r) => (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - r) < 5;
// Stroke widths along a horizontal cut
const strokes = (rings, y) => {
  const xs = [];
  for (const g of rings)
    for (let i = 0, j = g.length - 1; i < g.length; j = i++)
      if (g[i][1] > y !== g[j][1] > y) xs.push(g[j][0] + ((y - g[j][1]) / (g[i][1] - g[j][1])) * (g[i][0] - g[j][0]));
  xs.sort((a, b) => a - b);
  return xs.filter((_, i) => i % 2).map((x, i) => +(x - xs[2 * i]).toFixed(2));
};

(async () => {
  for (const i of items) assert(i.tip && i.tip.length > 50 && i.label, `option ${i.id} needs a tooltip`);
  assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/);
  assert(
    fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8').includes(`## ${APP_VERSION}\n`),
    'changelog entry missing',
  );
  assert.equal(
    fs.readFileSync(path.join(root, 'docs/settings.md'), 'utf8'),
    require('../tools/settings-doc.cjs').settingsDoc(),
    'run node tools/settings-doc.cjs',
  );
  // Links between the documents
  for (const f of ['README.md', 'CONTEXT.md', 'CONTRIBUTING.md', 'docs/guide.md', 'docs/settings.md'])
    for (const [, l] of fs.readFileSync(path.join(root, f), 'utf8').matchAll(/\]\((?!https?:|#)([^)#]+)/g))
      assert(fs.existsSync(path.join(root, path.dirname(f), l)), `${f}: broken link ${l}`);
  const marks = [...page.matchAll(/(?:src|href)="(?:js|vendor|style)[^"]*"/g)].map(m => m[0]);
  assert(
    marks.length > 14 && marks.every(m => m.endsWith(`?v=${APP_VERSION}"`)),
    '?v= in index.html must match js/version.js',
  );

  // Website: the imprint is put in as text, and nothing goes online without it
  {
    const { imprint } = require('../tools/site.cjs'),
      source = fs.readFileSync(path.join(root, 'imprint.html'), 'utf8'),
      done = imprint(source, 'Jane <b> Doe\r\n1 Sample Street\n\n12345 Sample City\nGermany\njane@example.com\n');
    assert(done.includes('Jane &#60;b&#62; Doe<br>\n1 Sample Street<br>'));
    assert(done.includes('href="mailto:jane@example.com"') && !/IMPRINT|without details/.test(done));
    for (const bad of [undefined, '', 'Jane Doe', 'Jane Doe\n1 Sample Street\n12345 Sample City\nGermany'])
      assert.throws(() => imprint(source, bad), /IMPRINT needs/);
  }

  // Hand-over to the slicers: only links to the expected places are used
  {
    const good = {
      easyprint_url: 'https://www.printables.com/slice?file_url=x',
      prusaslicer_url: 'prusaslicer://open?file=x',
    };
    assert.deepEqual(Core.readAnswer(JSON.stringify(good)), {
      easyprint: good.easyprint_url,
      prusaslicer: good.prusaslicer_url,
    });
    for (const bad of [
      '<html>',
      'null',
      '{}',
      JSON.stringify({ ...good, easyprint_url: 'javascript:alert(1)' }),
      JSON.stringify({ ...good, prusaslicer_url: 'https://example.com' }),
    ])
      assert.throws(() => Core.readAnswer(bad), /not understood/);
    const agents = [
      ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10, true],
      ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0, true],
      ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5, false],
      ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5, false],
      ['Mozilla/5.0 (Linux; Android 15; Pixel 9)', 5, false],
    ];
    for (const [agent, touch, has] of agents) assert.equal(Core.hasPrusaSlicer(agent, touch), has, agent);
  }

  // Project file: comes back unchanged, damaged or foreign files are refused
  const mask = Uint8Array.from({ length: 5000 }, (_, i) => (i % 7 < 3 ? 1 : 0)),
    state = {
      title: 'Ünï',
      type: 'image/png',
      bytes: Uint8Array.from({ length: 20000 }, (_, i) => i * 7),
      values: { ...defaults, size: 140, color1: '#ff0000' },
      auto: {
        sensitivity: true,
        outlineExtra: false,
        magnetCount: true,
        loopLevel: true,
        size: false,
        ...Object.fromEntries(Core.COLOR_SLOTS.map(k => [k, k !== 'color4'])),
      },
      fits: { mode: 'colors', invert: false, ignoreFills: true },
      cuts: [
        { type: 'magic', color: [255, 255, 255], w: 100, h: 50, runs: Core.pack(mask) },
        {
          type: 'back',
          width: 4,
          points: [
            [1, 2],
            [3, 4.5],
          ],
        },
      ],
      edits: [
        { type: 'part', color: [255, 255, 255], w: 100, h: 50, runs: Core.pack(mask) },
        {
          type: 'lasso',
          width: 3,
          points: [
            [0, 0],
            [5, 0],
            [5, 5],
          ],
        },
      ],
      simple: [{ type: 'merge', x: 3.5, y: 7 }],
      paint: [{ filament: 3, x: 3.5, y: 7 }],
    };
  const text = Core.writeProject(state);
  assert.deepEqual(Core.readProject(text), state);
  assert.deepEqual(Core.unpack(Core.pack(mask)), mask);
  const many = { ...state, simple: Array.from({ length: 5000 }, (_, i) => ({ type: 'fill', x: i, y: 0 })) };
  assert.equal(Core.readProject(Core.writeProject(many)).simple.length, 5000, 'what the app saves, it can open');
  const old = JSON.parse(text);
  delete old.paint;
  assert.deepEqual(Core.readProject(JSON.stringify(old)).paint, [], 'projects from before 0.2');
  const spoil = f => {
    const p = JSON.parse(text);
    f(p);
    return () => Core.readProject(JSON.stringify(p));
  };
  assert.throws(() => Core.readProject('{'), /damaged/);
  assert.throws(() => Core.readProject('{}'), /not a ToonPane/);
  assert.throws(
    spoil(p => {
      p.version = 2;
    }),
    /newer/,
  );
  for (const f of [
    p => {
      p.cuts[0].runs[0] = 1e9;
    },
    p => {
      p.cuts[1].points = [['x', 1]];
    },
    p => {
      p.edits[0].type = 'magic';
    },
    p => {
      p.picture.type = 'text/html';
    },
    p => {
      p.picture.data = '%';
    },
    p => {
      p.cuts[0].color = [1, 2];
    },
    p => {
      p.simple[0].x = 'a';
    },
    p => {
      p.paint[0].filament = 9;
    },
  ])
    assert.throws(spoil(f), /damaged/);
  assert.equal(
    spoil(p => {
      p.values.size = 1e6;
      p.values.mode = 'x';
    })().values.size,
    100,
    'bad values become defaults',
  );

  // Preset: only settings chosen by hand, also after a notes app changed the quotes, and from a project file
  const preset = Core.writePreset(state),
    wanted = { ...state.values };
  for (const k of ['sensitivity', 'magnetCount', 'loopLevel', 'invert', ...Core.COLOR_SLOTS.filter(k => state.auto[k])])
    delete wanted[k];
  if (state.values.ignoreFills === state.fits.ignoreFills) delete wanted.ignoreFills;
  assert(Core.isPreset(preset) && !Core.isPreset(text) && preset.length < 1500);
  for (const t of [preset, `My preset:\n${preset.replace(/"([^"]*)"/g, '“$1”')}\n`, text])
    assert.deepEqual(Core.readPreset(t), { settings: wanted, skipped: 0 });
  assert.deepEqual(
    Core.readPreset('{"format":"toonpane-preset","version":1,"settings":{"size":1e6,"future":1,"margin":3}}'),
    { settings: { margin: 3 }, skipped: 2 },
  );
  assert.throws(() => Core.readPreset(preset.slice(0, -9)), /not a complete/);
  assert.throws(() => Core.readPreset('{"a":1}'), /not a ToonPane/);
  assert.throws(() => Core.readPreset('{"format":"toonpane-preset","version":2}'), /newer/);
  assert.throws(() => Core.readPreset('{"format":"toonpane-preset","version":1}'), /damaged/);
  const W = await loadManifold(),
    build = (img, o) => {
      const t = Core.traceLines(img, o),
        m = Core.buildParts(W, t.rings, o);
      m.parts.forEach(watertight);
      return { ...m, t };
    };

  // Minimum line width
  const width = px => {
    const r = Core.traceLines(
      image(900, 200, (x, y) => y >= 100 && y < 100 + px),
      O,
    ).rings;
    assert.equal(r.length, 1);
    const ys = r[0].filter(p => Math.abs(p[0]) < 40).map(p => p[1]);
    return Math.max(...ys) - Math.min(...ys);
  };
  assert(Math.abs(width(2) - 0.8) < 0.08);
  assert(Math.abs(width(20) - 2.22) < 0.08);
  const square = Core.traceLines(
    image(900, 900, (x, y) => x > 300 && x < 600 && y > 300 && y < 600),
    O,
  ).rings[0];
  assert(Math.max(...square.map(p => Math.abs(p[0]))) < 16.8, 'corners must not bulge');

  // Slanted edges have no pixel steps
  const slant = Core.traceLines(
    image(900, 900, (x, y) => x > 50 && x < 850 && Math.abs(y - 450 - (x - 450) * 0.12) < 8),
    O,
  )
    .rings[0].filter(p => Math.abs(p[0]) < 30)
    .map(p => p[1] + p[0] * 0.12)
    .filter(v => v > 0);
  assert(Math.max(...slant) - Math.min(...slant) < 0.02, 'steps on a slanted edge');

  // Base shapes, loop, magnet, bridges
  const two = image(
    900,
    900,
    (x, y) => ring(200, 200, 150)(x, y) || ring(680, 680, 180)(x, y) || (x === 800 && y === 60),
  );
  for (const shape of ['silhouette', 'rectangle', 'circle'])
    for (const extra of [{}, { loop: 5, magnet: 10 }, { margin: 'flush' }]) {
      const m = build(two, { ...O, shape, ...extra });
      assert.equal(m.t.rings.length, 4, 'speck must be gone');
      assert.deepEqual(
        m.parts.map(p => p.filament),
        [1, 2],
      );
      fs.writeFileSync(
        path.join(process.env.OUT || require('node:os').tmpdir(), `${shape}-${Object.keys(extra)[0] || 'plain'}.3mf`),
        Buffer.from(await (await Core.make3mf(m, 'Test & <rings>')).arrayBuffer()),
      );
    }
  assert(build(two, O).notes[0].includes('Bridges'));
  assert(build(two, { ...O, connect: false }).notes[0].includes('2 loose pieces'));

  // Hanging loop: center of mass of the finished meshes right below the hole
  const heavy = image(
      900,
      900,
      (x, y) =>
        ring(250, 600, 200)(x, y) ||
        (x > 440 && x < 850 && y > 590 && y < 610) ||
        (x > 150 && x < 350 && y > 550 && y < 650),
    ),
    massX = m => {
      let v = 0,
        s = 0;
      for (const p of m.parts)
        for (let i = 0; i < p.t.length; i += 3) {
          const [a, b, c] = [0, 1, 2].map(k => p.v.subarray(3 * p.t[i + k], 3 * p.t[i + k] + 3)),
            d =
              (a[0] * (b[1] * c[2] - b[2] * c[1]) +
                a[1] * (b[2] * c[0] - b[0] * c[2]) +
                a[2] * (b[0] * c[1] - b[1] * c[0])) /
              6;
          v += d;
          s += (d * (a[0] + b[0] + c[0])) / 4;
        }
      return s / v;
    };
  for (const more of [{}, { shape: 'rectangle' }, { margin: 'flush', loop: 8 }]) {
    const m = build(heavy, { ...O, loop: 4, ...more });
    assert(Math.abs(massX(m) - m.hang[0]) < 0.05, `hangs straight ${massX(m)} ${m.hang[0]}`);
  }
  // Two loops: one below the other through the center of mass, or side by side at the same height above it
  for (const more of [{}, { shape: 'rectangle' }, { margin: 'flush' }]) {
    const chain = build(heavy, { ...O, loop: 4, loopSet: 'chain', ...more }),
      [up, low] = chain.loops;
    assert(up[0] === low[0] && up[1] > low[1] && Math.abs(massX(chain) - up[0]) < 0.05, 'chain hangs straight');
    const sides = build(heavy, { ...O, loop: 4, loopSet: 'sides', ...more }),
      [left, right] = sides.loops;
    assert(left[1] === right[1] && right[0] - left[0] > 40 && !sides.notes.some(n => n.includes('turn over')));
    for (const m of [chain, sides]) m.parts.forEach(watertight);
  }
  const lowSides = build(heavy, { ...O, loop: 4, loopSet: 'sides', loopLevel: 5 });
  assert(lowSides.notes.some(n => n.includes('turn over')) && Math.abs(lowSides.loopLevel - 5) <= 1);
  // Moved along the edge: the ring stays attached, the notes say what it does to the balance
  for (const by of [-50, -12.5, 10, 33, 50]) {
    const moved = build(heavy, { ...O, loop: 4, loopMove1: by }),
      still = build(heavy, { ...O, loop: 4 });
    moved.parts.forEach(watertight);
    assert(Math.hypot(moved.hang[0] - still.hang[0], moved.hang[1] - still.hang[1]) > 5);
    assert(moved.notes.some(n => /at an angle|turn over/.test(n)) && !still.notes.some(n => /angle|turn/.test(n)));
  }
  const right = build(heavy, { ...O, loop: 4, loopMove1: 5 }).hang[0];
  assert(right > build(heavy, { ...O, loop: 4 }).hang[0], 'positive values move the upper loop to the right');

  // Bookmark: a thin strip of the chosen length below the motif, on the side that lies on the print bed
  for (const more of [{}, { margin: 'flush' }, { loop: 4, loopSet: 'chain' }, { flat: true, colorHeight: 0.4 }]) {
    const o = { ...O, ...more },
      none = build(heavy, o),
      mark = build(heavy, { ...o, bookmark: true, bookmarkLength: 80, bookmarkWidth: 18, bookmarkHeight: 0.6 });
    mark.parts.forEach(watertight);
    // A lower loop sits at the end of the strip instead of on the motif
    assert(
      Math.abs(mark.size[1] - none.size[1] - 80) < (more.loop ? 3 : 0.1),
      `strip length ${mark.size[1] - none.size[1]}`,
    );
    const base = mark.parts[0].v,
      end = Math.min(...base.filter((_, i) => i % 3 === 1)),
      z = [];
    for (let i = 0; i < base.length; i += 3) if (base[i + 1] > end + 15 && base[i + 1] < end + 60) z.push(base[i + 2]);
    for (let i = 0; i < base.length; i += 3) if (base[i + 1] < end + 1) z.push(base[i + 2]);
    if (!more.loop)
      assert.deepEqual(
        [Math.min(...z), Math.max(...z)].map(v => +v.toFixed(3)),
        more.flat ? [1.4, 2] : [0, 0.6],
      );
  }

  // Flush: the base covers exactly the filled motif, also in the notch between two touching circles
  const eight = image(900, 900, (x, y) => ring(300, 450, 200)(x, y) || ring(640, 450, 150)(x, y));
  const flush = build(eight, { ...OUT, margin: 'flush' }),
    zero = build(eight, { ...OUT, margin: 0 });
  const solid = W.CrossSection.nonZero(
    flush.t.rings.filter(r => {
      let s = 0;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
      return s > 0;
    }),
  ).area();
  console.log(
    'base area mm²: motif',
    solid.toFixed(1),
    'flush',
    flush.area.toFixed(1),
    'margin 0',
    zero.area.toFixed(1),
  );
  assert(Math.abs(flush.area - solid) < 2, 'only the 0.02 mm tolerance of simplify');
  assert(zero.area > solid + 3);

  // Outline: ring with a loose stroke and a small extra, 1 mm = 9 px
  const fig = gap =>
    image(
      900,
      900,
      (x, y) =>
        (ring(450, 550, 300)(x, y) && !(x > 740 && Math.abs(y - 550) < gap / 2)) ||
        (Math.abs(x - 450) < 5 && y > 60 && y < 250) ||
        ring(100, 100, 40)(x, y),
    );
  const mm = y => (450 - y) / 9,
    cut = (o, y, gap = 0) => strokes(Core.traceLines(fig(gap), o).rings, mm(y));
  cut(OUT, 550).forEach((b, i) => assert(Math.abs(b - cut(O, 550)[i] - 1) < 0.15, 'outline is 1 mm wider'));
  cut(OUT, 100).forEach((b, i) => assert(Math.abs(b - cut(O, 100)[i]) < 0.1, 'stroke and extra stay thin'));
  cut({ ...OUT, keepThin: false }, 100).forEach((b, i) => assert(b > cut(O, 100)[i] + 0.8, 'everything is outlined'));
  assert.equal(cut(OUT, 550, 12).length, 2, '1.3 mm gap bridged');
  assert.equal(cut({ ...OUT, closeGaps: 0 }, 550, 12).length, 1, 'gap stays open');
  assert(
    build(fig(40), OUT).t.notes.some(t => t.includes('gap')),
    'large gap reported',
  );
  assert.equal(cut({ ...OUT, closeGaps: 5 }, 550, 40).length, 2, 'large gap bridged on request');

  // Colored picture: gray figure with a darker painted shadow, a black pupil and thin outlines
  const paint = f => {
    const m = image(900, 900, () => false);
    for (let y = 0; y < 900; y++)
      for (let x = 0; x < 900; x++) {
        const v = f(x, y);
        m.data.set([v, v, v, 255], 4 * (y * 900 + x));
      }
    return m;
  };
  const toon = paint((x, y) => {
    const d = Math.hypot(x - 450, y - 450),
      e = Math.hypot(x - 520, y - 350);
    return Math.abs(d - 400) < 2.5 || Math.abs(e - 60) < 2 || e < 25
      ? 30
      : d > 400
        ? 255
        : e < 60
          ? 250
          : x < 330
            ? 68
            : 111;
  });
  assert(Core.looksColored(toon, false));
  assert(!Core.looksColored(two, false));
  assert(!Core.looksColored(fig(0), false));
  const row = (o, y) => strokes(Core.traceLines(toon, { ...O, ...o }).rings, mm(y));
  assert(row({}, 700)[0] > 50, 'a plain threshold fills the figure');
  assert.equal(row({ ignoreFills: true }, 700).length, 2, 'only the outline, no line along the shadow');
  assert.equal(row({ ignoreFills: true }, 350).length, 5, 'outline, eye and solid pupil');
  // A narrow fill between two lines, such as a finger, is not a stroke
  const finger = (width, shade) =>
      paint((x, y) => {
        const d = Math.hypot(x - 300, y - 450),
          f = x > 500 && x < 760 ? Math.abs(y - 450) : 1e9;
        if (f < width / 2) return shade;
        if (f < width / 2 + 2) return 30;
        return Math.abs(d - 230) < 2.5 ? 30 : d > 230 ? 255 : y > 500 ? 68 : shade;
      }),
    open = (width, shade) => {
      const { m } = Core.detect(finger(width, shade), { ...O, sensitivity: null, ignoreFills: true });
      return !m[450 * 900 + 650] && !!m[(450 + width / 2 + 1) * 900 + 650];
    };
  for (const width of [4, 6, 8]) assert(open(width, 197), `finger with ${width} px stays open`);
  // A light part of the figure without dark lines still counts towards the motif, so it is not cut off
  const pale = paint((x, y) =>
    Math.hypot(x - 300, y - 450) < 230 ? 60 : x > 300 && x < 760 && Math.abs(y - 450) < 9 ? 215 : 255,
  );
  const box = Core.findMotif(pale, { ...O, sensitivity: null, ignoreFills: true });
  assert((box.x + box.w) * 900 >= 758, 'pale finger belongs to the motif');
  // The outline runs around a finger, not across it
  {
    const m = new Uint8Array(900 * 900);
    for (let y = 0; y < 900; y++)
      for (let x = 0; x < 900; x++) {
        const d = Math.hypot(x - 300, y - 450),
          f = Math.abs(y - 450),
          arm = x > 500 && x < 760;
        if (Math.abs(d - 230) < 4 && !(arm && f < 3)) m[y * 900 + x] = 1;
        if (d > 226 && x > 500 && x < 768 && f < 6 && (f >= 3 || x >= 760)) m[y * 900 + x] = 1;
      }
    Core.addOutline(m, 900, 900, { ...OUT, size: 100, minLine: 0.5, outlineExtra: 1, fillNarrow: 1.2 }, 9);
    assert(!m[450 * 900 + 540] && !m[450 * 900 + 650], 'finger stays open');
    assert(m[442 * 900 + 650] && m[458 * 900 + 650], 'finger gets an outline');
    assert(!m[438 * 900 + 650] && m[450 * 900 + 62], 'a thinner one than the figure');
  }
  // Signature: outside goes, details inside stay
  const signed = image(
    900,
    900,
    (x, y) => ring(450, 400, 300)(x, y) || ring(450, 400, 30)(x, y) || ring(820, 850, 20)(x, y),
  );
  assert.equal(Core.traceLines(signed, O).rings.length, 6);
  assert.equal(Core.traceLines(signed, { ...O, mainOnly: true }).rings.length, 4);

  // Erasing: a cut through the outline is closed, a loose part disappears, details inside go without a trace
  const erase = (img, f) =>
    Object.assign(img, { erase: Uint8Array.from({ length: 810000 }, (_, i) => (f(i % 900, (i / 900) | 0) ? 1 : 0)) });
  const blank = () =>
    image(900, 900, (x, y) => ring(450, 400, 300)(x, y) || ring(450, 400, 30)(x, y) || ring(820, 850, 20)(x, y));
  const cutOff = Core.traceLines(
    erase(blank(), x => x > 600),
    O,
  );
  assert.equal(cutOff.rings.length, 4, 'closed again, signature gone');
  const xs = cutOff.rings.flat().map(p => p[0]);
  assert(Math.abs(Math.max(...xs) - 150 / 9) < 0.8, 'new line follows the cut');
  assert.equal(
    Core.traceLines(
      erase(blank(), (x, y) => Math.hypot(x - 450, y - 400) < 60),
      O,
    ).rings.length,
    4,
    'no line around the erased detail',
  );
  const flat = Core.findLines(blank(), O),
    count = (x, y) => Core.partAt(flat, 900, 900, x, y);
  assert(count(820, 850).part[850 * 900 + 840]);
  assert(!count(820, 850).part[400 * 900 + 480]);
  assert(count(450, 372).part[400 * 900 + 480]);
  assert.equal(count(150, 400).reason, 'outline');
  assert.equal(count(600, 400).reason, 'nothing');
  assert(Core.sizeForDetails(blank(), O) <= 100);
  assert(
    Core.sizeForDetails(
      image(900, 900, (x, y) => ring(450, 450, 400)(x, y) || (Math.hypot(x - 450, y - 450) < 400 && x % 14 < 4)),
      O,
    ) > 110,
  );

  // Smooth lines: a zigzag becomes straight and keeps its width, a circle keeps its size, a crossing and a dot stay
  const spread = (img, o) => {
    const g = Core.traceLines(img, { ...O, ...o }).rings,
      ys = g[0].filter(p => Math.abs(p[0]) < 30).map(p => p[1]);
    return Math.max(...ys) - Math.min(...ys);
  };
  const zigzag = image(900, 300, (x, y) => Math.abs(y - 150 - Math.abs((x % 24) - 12) * 1.5 + 9) < 7);
  assert(spread(zigzag, {}) > 3);
  assert(spread(zigzag, { smooth: 5 }) < 2.1, `flat ${spread(zigzag, { smooth: 5 })}`);
  assert(spread(zigzag, { smooth: 5 }) > 0.7);
  const bar = image(900, 300, (x, y) => y >= 140 && y < 160);
  assert(Math.abs(spread(bar, { smooth: 5 }) - spread(bar, {})) < 0.15, 'lines keep their width');
  const wheel = Core.traceLines(
    image(
      900,
      900,
      (x, y) =>
        ring(450, 450, 400)(x, y) ||
        (Math.abs(x - 450) < 5 && Math.abs(y - 450) < 400) ||
        (Math.abs(y - 450) < 5 && Math.abs(x - 450) < 400) ||
        Math.hypot(x - 300, y - 300) < 14,
    ),
    { ...O, smooth: 6 },
  ).rings;
  assert.equal(wheel.length, 6, 'outer edge, four areas, dot');
  assert(Math.abs(Math.max(...wheel.flat().map(p => p[0])) - 405 / 9) < 0.3, 'no shrinking');

  // Narrow areas, 1 mm = 9 px: box with a 2 mm strip on the left, and a ring with a 1.6 mm hole and thick walls
  const strip = () =>
    image(900, 900, (x, y) => {
      const q = x >= 50 && x < 650 && y >= 100 && y < 800,
        e = Math.hypot(x - 780, y - 200);
      return (q && (x < 58 || x >= 642 || y < 108 || y >= 792 || (x >= 76 && x < 84))) || (e > 7 && e < 60);
    });
  const lean = (more, points) => Core.traceLines(strip(), { ...O, ...more }, points).relief;
  assert.equal(lean({}).narrow.length, 2);
  assert.equal(lean({ warnArea: 0 }).narrow.length, 0);
  assert.equal(lean({ warnArea: 1.7 }).narrow.length, 1);
  const merged = lean({ simplify: 'merge' }),
    at = (r, x, y) => r.m[(y + r.pad) * r.w + x + r.pad];
  assert.deepEqual(
    merged.done.map(d => d.type).sort(),
    ['fill', 'merge'],
    'the hole has no neighbor behind a thin line',
  );
  assert.equal(merged.narrow.length, 0);
  assert.equal(at(merged, 80, 400), 0);
  for (const [x, y] of [
    [53, 400],
    [300, 103],
    [80, 103],
    [780, 200],
  ])
    assert.equal(at(merged, x, y), 1, `outline and hole at ${x},${y}`);
  const spot = (type, x, y) => ({ type, x: x / 900, y: y / 900 });
  const single = lean({}, [spot('fill', 67, 400)]);
  assert.equal(at(single, 67, 400), 1);
  assert.equal(at(single, 80, 400), 1);
  assert.equal(single.narrow.length, 1);
  const keep = lean({ simplify: 'fill' }, [spot('keep', 67, 400)]);
  assert.equal(at(keep, 67, 400), 0);
  assert.equal(at(keep, 780, 200), 1);
  assert.equal(keep.narrow.length, 0, 'kept areas are not reported');

  // Colors: a box with four fields (red, slightly different red, blue, white) and black lines, 1 mm = 9 px
  const fieldsAt = (x, y) => {
    if (x < 100 || y < 100 || x >= 800 || y >= 800) return [255, 255, 255];
    if ([100, 446, 792].some(v => (x >= v && x < v + 8) || (y >= v && y < v + 8))) return [0, 0, 0];
    return x < 450 ? (y < 450 ? [220, 40, 40] : [170, 50, 60]) : y < 450 ? [40, 80, 200] : [255, 255, 255];
  };
  const paintBy = f => {
    const data = new Uint8ClampedArray(900 * 900 * 4);
    for (let i = 0; i < 810000; i++) data.set([...f(i % 900, (i / 900) | 0), 255], 4 * i);
    return { data, width: 900, height: 900 };
  };
  const fields = paintBy(fieldsAt),
    FOUR = ['#ffffff', '#1a1a1a', '#e5483a', '#f5b700'],
    colorBy = (o, paint = []) => {
      const t = Core.traceLines(fields, { ...O, ignoreFills: true }),
        p = t.relief.pad,
        c = Core.colorAreas(
          fields,
          t.relief,
          { palette: FOUR, colorMatch: 'picture', ...o },
          paint.map(s => ({ filament: s[0], x: s[1] + p, y: s[2] + p })),
        );
      const at = (x, y) => c.filament[Core.areaAt(t.relief.areas, t.relief.w, t.relief.h, x + p, y + p, 0).k - 1];
      return { ...c, t, got: [at(250, 250), at(250, 650), at(650, 250), at(650, 650)] };
    };
  // A warm tint: the cream shirt counts as white, the skin does not; white paper needs no correction
  {
    const tinted = paintBy((x, y) => {
        const d = Math.hypot(x - 450, y - 450);
        if (y < 100) return [235, 225, 206];
        if (d > 300) return [70, 130, 200];
        if (d > 294 || Math.abs(x - 450) < 3) return [30, 25, 22];
        return x < 450 ? [231, 206, 171] : [233, 189, 139];
      }),
      white = Core.whitePoint(tinted),
      at = o => {
        const t = Core.traceLines(tinted, { ...O, ignoreFills: true, colors: 4 }),
          p = t.relief.pad,
          c = Core.colorAreas(tinted, t.relief, { palette: FOUR, colorMatch: 'picture', ...o });
        return [300, 600].map(
          x => c.filament[Core.areaAt(t.relief.areas, t.relief.w, t.relief.h, x + p, 450 + p, 0).k - 1],
        );
      };
    assert(white && at({ white })[0] === 1 && at({ white })[1] > 2, 'shirt is white, skin is not');
    assert(at({})[0] > 2, 'without the correction, the shirt is not white');
    assert.equal(Core.whitePoint(image(100, 100, (x, y) => x === y)), null);
    // A red tongue that touches the face through a small gap becomes an area of its own, but only in color
    const mouth = same =>
        paintBy((x, y) => {
          const d = Math.hypot(x - 450, y - 450),
            e = Math.hypot(x - 450, y - 500);
          if (Math.abs(d - 350) < 4) return [30, 25, 22];
          if (Math.abs(e - 90) < 4 && !(Math.abs(x - 450) < 2 && y > 500)) return [30, 25, 22];
          return d > 350 ? [255, 255, 255] : e < 90 && !same ? [203, 90, 80] : [240, 195, 150];
        }),
      areas = (same, colors) =>
        Core.traceLines(mouth(same), { ...O, ignoreFills: true, colors }).relief.areas.list.length;
    assert.deepEqual([areas(false, 4), areas(true, 4), areas(false, 2)], [2, 1, 1]);
  }
  const four = colorBy({});
  assert.equal(four.got[0], four.got[1], 'similar reds share a filament');
  assert.deepEqual([...four.got].sort(), [1, 3, 3, 4], 'white stays part of the base');
  assert.equal(four.suggested.length, 2);
  const five = colorBy({ palette: [...FOUR, '#111111'] }).got;
  assert(
    five.every((f, i) => f === four.got[i] || f === 5) && five.filter(f => f === 5).length === 1,
    'one more filament keeps all other numbers',
  );
  assert.deepEqual(colorBy({ palette: FOUR.slice(0, 2) }).got, [1, 1, 1, 1], 'two filaments: no colors');
  assert.equal(
    new Set(colorBy({ palette: [...FOUR, '#111111', '#222222'] }).got).size,
    4,
    'both reds with more filaments',
  );
  assert.deepEqual(
    colorBy({ palette: ['#ffffff', '#1a1a1a', '#0000ff', '#ff0000'], colorMatch: 'filaments' }).got,
    [4, 4, 3, 1],
    'nearest of my filaments',
  );
  assert.deepEqual(
    colorBy({ palette: ['#ffffff', '#1a1a1a', '#ff8080', '#602030'], colorMatch: 'filaments' }).got.slice(0, 2),
    [3, 4],
    'similar areas are not joined before the nearest filament is chosen',
  );
  assert.deepEqual(
    colorBy({}, [
      [2, 650, 650],
      [9, 250, 250],
    ]).got.slice(2),
    [four.got[2], 2],
    'chosen by hand',
  );

  // Magnets: the estimate stays close to catalog values, in newtons
  for (const [d, h, f] of [
    [6, 2, 7.3],
    [8, 1, 5.3],
    [8, 3, 14.7],
    [10, 3, 17.7],
    [20, 10, 108],
    [30, 3, 65.7],
    [30, 10, 196],
    [60, 5, 206],
  ])
    assert(Math.abs(Core.pull(d, h) / f - 1) < 0.2, `pull ${d} × ${h}: ${Core.pull(d, h)}`);
  assert.equal(Core.magnetsNeeded(10, 10, 1), 1);
  // The suggested base always holds the magnet, one layer less does not
  for (const thick of [0.5, 1, 2, 3.3, 5])
    for (const h of [0.08, 0.12, 0.2, 0.28])
      for (const f of [0.12, 0.2, 0.28]) {
        const n = Core.flushLayers(thick, h, f),
          depth = n => f + (n - 1) * h - 0.6;
        assert(depth(n) > thick + 0.099 && depth(n - 1) < thick + 0.1, `${thick} ${h} ${f}: ${n}`);
      }
  assert(Core.magnetsNeeded(40, 6, 1) > Core.magnetsNeeded(40, 10, 1));
  {
    // A square plate of 160 mm: four magnets go to the middle of its quarters
    const square = r => [
        [-r, -r],
        [r, -r],
        [r, r],
        [-r, r],
      ],
      plate = [square(80), square(78).reverse()],
      with_ = o => Core.buildParts(W, plate, { ...O, margin: 0, magnet: 10, magnetThick: 1, ...o }),
      none = with_({ magnet: 0 }).parts[0].volume;
    const four = with_({ magnetCount: 4 });
    assert.equal(four.magnets.length, 4);
    for (const [x, y] of four.magnets) assert(Math.hypot(Math.abs(x) - 40, Math.abs(y) - 40) < 4, `${x} ${y}`);
    watertight(four.parts[0]);
    assert(Math.abs(none - four.parts[0].volume - 4 * Math.PI * 5.1 ** 2 * 1.1) < 5, 'four pockets');
    assert(Math.hypot(...with_({ magnetCount: 1 }).magnets[0]) < 3, 'one magnet sits in the middle');
    const auto = with_({ magnetCount: 0 });
    assert(auto.magnets.length >= 3 && !auto.notes.length, `${auto.magnets.length} ${auto.notes}`);
    assert(
      with_({ magnetCount: 1 }).notes.some(n => n.includes('at least')),
      'one small magnet is too weak',
    );
    assert.equal(with_({ magnetCount: 0, magnet: 30, magnetThick: 1.4 }).notes.length, 0);
    // The note never asks for more layers than there are
    const thick = o => with_({ magnetThick: 3, layerHeight: 0.12, firstLayer: 0.2, ...o }).notes.join();
    assert(/to 31 layers/.test(thick({ mostLayers: 31 })) && /larger “Layer height”/.test(thick({ mostLayers: 30 })));
    assert(with_({ magnetCount: 12, magnet: 5 }).magnets.length === 12);
    // Only a narrow strip: fewer fit, and none overlap
    const strip = [
        [
          [-20, -5],
          [20, -5],
          [20, 5],
          [-20, 5],
        ],
        [
          [-19, 4],
          [19, 4],
          [19, -4],
          [-19, -4],
        ],
      ],
      few = Core.buildParts(W, strip, { ...O, margin: 0, magnet: 6, magnetThick: 1, magnetCount: 12 });
    assert(few.magnets.length >= 3 && few.magnets.length < 6 && few.notes.some(n => n.startsWith('Only')));
    few.magnets.forEach((p, i) =>
      few.magnets.slice(i + 1).forEach(q => assert(Math.hypot(p[0] - q[0], p[1] - q[1]) > 8, 'magnets apart')),
    );
    watertight(few.parts[0]);
  }

  // Colored parts are watertight and do not overlap; together with the base they fill exactly the plate
  // Several areas of the picture can end up in one gap of the model: most points decide, not the first one
  {
    const box = (r, up) =>
        (up ? q => q : q => q.reverse())([
          [-r, -r],
          [r, -r],
          [r, r],
          [-r, r],
        ]),
      rings = [box(20, true), box(18, false)],
      fills = [{ filament: 3, x: 1, y: 1 }];
    for (let x = -15; x < 16; x += 5) fills.push({ filament: 4, x, y: 5 });
    const o = { ...O, colorHeight: 0.4, palette: ['#ffffff', '#000000', '#ff0000', '#00ff00'] };
    assert.deepEqual(
      Core.buildParts(W, rings, o, fills).parts.map(p => p.filament),
      [1, 2, 4],
    );
  }
  const inks = (c, o) => Core.buildParts(W, c.t.rings, { ...O, ...o }, c.fills),
    sum = p => p.parts.reduce((s, q) => s + q.volume, 0),
    plain = inks(four, { colorHeight: 0 });
  for (const colorHeight of [0.4, 2])
    for (const more of [{}, { margin: 'flush' }, { loop: 4 }, { magnet: 10, magnetThick: 1.5 }, { minLine: 0.4 }]) {
      const k = inks(four, { colorHeight, palette: FOUR, ...more });
      assert.deepEqual(
        k.parts.map(p => p.filament),
        [1, 2, 3, 4],
      );
      assert.equal(k.parts[3].name, 'Color 4 #F5B700');
      k.parts.forEach(watertight);
      const whole = inks(four, { colorHeight: 0, ...more });
      assert(Math.abs(sum(k) - sum(whole)) < 0.5, `volume ${sum(k)} ${sum(whole)}`);
      const z = [2, 5, 8].map(n => k.parts[2].v[n]);
      assert(
        Math.min(...z) >= 2 - colorHeight - 1e-5 && Math.max(...k.parts[2].v.filter((_, i) => i % 3 === 2)) <= 2 + 1e-5,
      );
    }
  // Smooth front and picture on both sides: nothing stands out, no overlaps or holes, the same picture on both faces
  const span = p => {
      const z = p.v.filter((_, i) => i % 3 === 2);
      return [Math.min(...z), Math.max(...z)].map(v => +v.toFixed(3));
    },
    // Area of a part that lies in the plane z
    face = (p, z) => {
      let a = 0;
      for (let i = 0; i < p.t.length; i += 3) {
        const [q, r, s] = [0, 1, 2].map(k => p.v.subarray(3 * p.t[i + k], 3 * p.t[i + k] + 3));
        if ([q, r, s].every(v => Math.abs(v[2] - z) < 1e-5))
          a += Math.abs((r[0] - q[0]) * (s[1] - q[1]) - (s[0] - q[0]) * (r[1] - q[1])) / 2;
      }
      return a;
    };
  for (const more of [{}, { margin: 'flush' }, { loop: 4, loopSet: 'chain' }, { colorHeight: 1, backHeight: 1 }]) {
    const o = { colorHeight: 0.4, backHeight: 0.4, palette: FOUR, ...more },
      flat = inks(four, { ...o, flat: true }),
      raised = inks(four, o),
      front = inks(four, { ...o, flat: true, backHeight: 0 });
    for (const k of [flat, raised, front]) k.parts.forEach(watertight);
    assert.equal(flat.size[2], 2);
    assert.equal(raised.size[2], 3);
    assert(Math.abs(sum(flat) - flat.area * 2) < 0.5, 'the parts fill the whole plate');
    assert(Math.abs(sum(front) - front.area * 2) < 0.5);
    for (const n of [1, 2, 3]) {
      assert.deepEqual(span(flat.parts[n]), [0, 2]);
      assert(face(flat.parts[n], 0) > 50, 'visible on the back');
      assert(Math.abs(face(flat.parts[n], 0) - face(flat.parts[n], 2)) < 0.1, 'same picture on both sides');
      assert(Math.abs(face(raised.parts[n], 0) - face(flat.parts[n], 0)) < 0.1);
      assert.deepEqual(span(front.parts[n]), [2 - o.colorHeight, 2]);
    }
    assert.equal(flat.through, o.colorHeight === 1);
  }
  // Two filaments are enough, and a front of one layer may replace the whole base
  const two2 = build(two, { ...O, flat: true, colorHeight: 0.4 });
  assert.deepEqual(
    two2.parts.map(p => [p.filament, ...span(p)]),
    [
      [1, 0, 2],
      [2, 1.6, 2],
    ],
  );
  build(two, { ...O, flat: true, baseHeight: 0.2, colorHeight: 0.2 }).parts.forEach(watertight);
  // The file lies on its front: turned over, not mirrored
  {
    const files = unzip(Buffer.from(await (await Core.make3mf(two2, 'Flat')).arrayBuffer())),
      relief = files['3D/parts.3dmodel'].split('<object ')[2],
      points = [...relief.matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/g)].map(m => m.slice(1).map(Number)),
      tris = [...relief.matchAll(/<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"/g)].map(m => m.slice(1).map(Number)),
      volume = tris.reduce((s, t) => {
        const [a, b, c] = t.map(i => points[i]);
        return (
          s +
          (a[0] * (b[1] * c[2] - b[2] * c[1]) +
            a[1] * (b[2] * c[0] - b[0] * c[2]) +
            a[2] * (b[0] * c[1] - b[1] * c[0])) /
            6
        );
      }, 0);
    assert.deepEqual([Math.min(...points.map(p => p[2])), Math.max(...points.map(p => p[2]))], [0, 0.4]);
    assert(Math.abs(volume - two2.parts[1].volume) < 0.5, 'faces still point outwards');
    assert(Math.abs(points[0][0] + two2.parts[1].v[0]) < 1e-3 && Math.abs(points[0][1] - two2.parts[1].v[1]) < 1e-3);
  }

  const dark = inks(colorBy({}, [[2, 250, 250]]), { colorHeight: 0.4 });
  dark.parts.forEach(watertight);
  assert(dark.parts[1].volume > plain.parts[1].volume + 500, 'dark areas belong to the relief');

  // A gap of 2 mm in the line between two areas
  const broken = image(900, 900, (x, y) => {
    const q = x >= 50 && x < 850 && y >= 50 && y < 850;
    return q && (x < 58 || x >= 842 || y < 58 || y >= 842 || (Math.abs(x - 450) < 5 && Math.abs(y - 450) > 9));
  });
  const areasWith = closeInner => Core.traceLines(broken, { ...O, closeInner }).relief.areas.list.length;
  assert.deepEqual([0, 1.5, 3].map(areasWith), [1, 1, 2]);

  // One file for all slicers: linked components for Bambu Studio and OrcaSlicer, one unlinked mesh for PrusaSlicer
  const colored = inks(four, { colorHeight: 0.4 }),
    entries = unzip(Buffer.from(await (await Core.make3mf(colored, 'A & B')).arrayBuffer())),
    linked = [...entries['_rels/.rels'].matchAll(/Target="\/([^"]+)"/g)].map(m => m[1]),
    matches = (text, r) => [...text.matchAll(r)].length,
    triangles = colored.parts.map(p => p.t.length / 3);
  assert.deepEqual(linked, ['3D/parts.3dmodel']);
  assert.deepEqual(
    Object.keys(entries).filter(n => n.endsWith('.model')),
    ['3D/3dmodel.model'],
    'PrusaSlicer loads every .model file',
  );
  assert.equal(matches(entries[linked[0]], /<component /g), 4);
  assert.deepEqual(
    [...entries['Metadata/model_settings.config'].matchAll(/<part.*?key="extruder" value="(\d)"/g)].map(m => +m[1]),
    [1, 2, 3, 4],
  );
  const ranges = [
    ...entries['Metadata/Slic3r_PE_model.config'].matchAll(
      /firstid="(\d+)" lastid="(\d+)".*?key="extruder" value="(\d)"/g,
    ),
  ].map(m => m.slice(1).map(Number));
  assert.deepEqual(
    ranges.map(([a, b, f]) => [b - a + 1, f]),
    triangles.map((n, i) => [n, i + 1]),
  );
  assert(ranges.every(([a], i) => a === (i ? ranges[i - 1][1] + 1 : 0)));
  const joined = entries['3D/3dmodel.model'];
  assert.equal(matches(joined, /<triangle /g), ranges.at(-1)[1] + 1, 'the list of parts covers all triangles');
  assert(!/<item[^>]*transform/.test(joined), 'PrusaSlicer 2.9 ignores transforms here');
  assert(Math.max(...[...joined.matchAll(/v\d="(\d+)"/g)].map(m => +m[1])) === matches(joined, /<vertex /g) - 1);

  // Cutting out: green shaded background, orange figure with a dark outline, red ball next to it
  const scene = { width: 300, height: 200, data: new Uint8ClampedArray(240000) },
    kind = (x, y) => (Math.hypot(x - 100, y - 100) < 50 ? 1 : Math.hypot(x - 240, y - 60) < 20 ? 2 : 0);
  for (let y = 0; y < 200; y++)
    for (let x = 0; x < 300; x++)
      scene.data.set(
        [
          [90 + y / 5, 180, 110, 255],
          Math.hypot(x - 100, y - 100) > 46 ? [20, 20, 20, 255] : [235, 150, 60, 255],
          [200, 50, 60, 255],
        ][kind(x, y)],
        4 * (y * 300 + x),
      );
  const chosen = m =>
    [0, 1, 2].map(k => {
      let all = 0,
        hit = 0;
      for (let i = 0; i < 60000; i++)
        if (kind(i % 300, (i / 300) | 0) === k) {
          all++;
          hit += m[i];
        }
      return +(hit / all).toFixed(2);
    });
  const loop = (cx, cy, r) =>
    Uint8Array.from({ length: 60000 }, (_, i) => (Math.hypot((i % 300) - cx, ((i / 300) | 0) - cy) < r ? 1 : 0));
  assert.deepEqual(
    chosen(Core.shrinkWrap(scene, new Uint8Array(60000).fill(1), 30, 0.95).inside),
    [0, 1, 1],
    'only the background goes',
  );
  assert.deepEqual(
    chosen(Core.shrinkWrap(scene, loop(100, 100, 80), 30, 0.95).inside),
    [0, 1, 0],
    'loop snaps to the figure',
  );
  // Busy background: patches in many greens and browns, a figure in two colors that also appear as small spots outside
  const noise = (x, y) => ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) ** 2,
    figureAt = (x, y) =>
      Math.hypot((x - 200) / 70, (y - 150) / 100) < 1 || (Math.abs(x - 200) < 15 && y > 200 && y < 290),
    meadow = { width: 400, height: 320, data: new Uint8ClampedArray(4 * 400 * 320) };
  for (let y = 0; y < 320; y++)
    for (let x = 0; x < 400; x++) {
      const v = noise((x / 9) | 0, (y / 6) | 0),
        u = noise((x / 17) | 0, (y / 11) | 0),
        spot = u > 0.97;
      const c =
        figureAt(x, y) || spot
          ? y < 130
            ? [235, 210, 90]
            : [220, 120, 40]
          : [40 + 110 * u, 70 + 120 * v, 40 + 60 * u];
      meadow.data.set([...c.map(k => k + 12 * noise(x, y)), 255], 4 * (y * 400 + x));
    }
  const wrong = (all, loop) => {
    const m = Core.shrinkWrap(meadow, loop, 30, 0.95, all).inside;
    return m.reduce((s, v, i) => s + (v !== (figureAt(i % 400, (i / 400) | 0) ? 1 : 0)), 0) / 128000;
  };
  const rough = Uint8Array.from({ length: 128000 }, (_, i) =>
    Math.hypot(((i % 400) - 200) / 120, (((i / 400) | 0) - 160) / 145) < 1 ? 1 : 0,
  );
  assert(wrong(false, rough) < 0.01, `lasso on a busy background ${wrong(false, rough)}`);
  assert(wrong(true, new Uint8Array(128000).fill(1)) < 0.01, 'remove a busy background');
  // Smallest cut of a 3 x 3 grid (plus border): the weak link in the middle row gives way
  const link = new Float32Array(8 * 25),
    pull = new Float32Array(25),
    join = (p, d, v) => {
      link[8 * p + d] = link[8 * (p + [-6, -5, -4, -1, 1, 4, 5, 6][d]) + 7 - d] = v;
    };
  pull[11] = 9;
  pull[13] = -9;
  join(11, 4, 5);
  join(12, 4, 2);
  assert.deepEqual([...Core.minCut(5, pull, link)].slice(11, 14), [1, 1, 0]);

  assert.deepEqual(chosen(Core.wand(scene, 5 * 300 + 5, 60)), [1, 0, 0], 'wand takes the background');
  assert(!Core.plainBorder({ ...scene, data: scene.data.map((v, i) => (i % 4 < 3 && i < 60000 ? 255 - v : v)) }));
  assert(Core.plainBorder(two));

  // Thin model: 1 layer base, 4 layers relief
  assert(Math.abs(build(two, { ...O, baseHeight: 0.2, reliefHeight: 0.8 }).size[2] - 1) < 1e-6);
  assert.deepEqual(build(image(1000, 1000, ring(500, 500, 480)), { ...O, size: 240 }).notes, []);
  assert.equal(
    Core.buildParts(
      W,
      Core.traceLines(
        image(300, 300, () => false),
        { ...O, sensitivity: 50 },
      ).rings,
      O,
    ),
    null,
  );
  console.log('ok');
})().catch(e => {
  console.error(String(e.stack || e).slice(0, 1500));
  process.exit(1);
});
