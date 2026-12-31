// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frank Beutell
// Project files: picture, settings, cutouts and erased parts in one JSON file. Presets: only the settings, as short JSON text.
// No page access (DOM), so it also runs in Node.js for the tests.
(() => {
  'use strict';
  const FORMAT = 'toonpane-project',
    VERSION = 1,
    LIMIT = 100e6, // characters
    STEPS = 50000; // far more than anyone makes by hand

  // Masks as run lengths, starting with the number of zeros
  const pack = m => {
    const r = [];
    let v = 0,
      n = 0;
    for (const x of m) {
      if (x === v) n++;
      else {
        r.push(n);
        v = x;
        n = 1;
      }
    }
    r.push(n);
    return Uint32Array.from(r);
  };
  const unpack = runs => {
    let n = 0;
    for (const r of runs) n += r;
    const m = new Uint8Array(n);
    let i = 0,
      v = 0;
    for (const r of runs) {
      if (v) m.fill(1, i, i + r);
      i += r;
      v = 1 - v;
    }
    return m;
  };

  function toBase64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(s);
  }
  const fromBase64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

  // One step of `cuts` or `edits` without canvases and typed arrays
  const plain = ({ type, color, runs, w, h, points, width }) =>
    runs
      ? { type, color, w, h, runs: [...runs] }
      : { type, width, points: points.map(p => p.map(v => Math.round(v * 100) / 100)) };

  function writeProject({ title, type, bytes, values, auto, fits, cuts, edits, simple, paint }) {
    return JSON.stringify({
      format: FORMAT,
      version: VERSION,
      app: globalThis.APP_VERSION,
      title,
      picture: { type, data: toBase64(bytes) },
      values,
      auto,
      fits,
      cuts: cuts.map(plain),
      edits: edits.map(plain),
      simple,
      paint,
    });
  }

  const number = v => typeof v === 'number' && Number.isFinite(v);
  const valid = (i, v) =>
    i.type === 'range'
      ? number(v) && v >= i.min && v <= i.max
      : i.type === 'check'
        ? typeof v === 'boolean'
        : i.type === 'choice'
          ? i.choices.some(c => c[0] === v)
          : i.type === 'select'
            ? i.choices.includes(v)
            : /^#[0-9a-f]{6}$/i.test(v);
  // Colors that follow the picture; base and relief do not
  const COLOR_SLOTS = [3, 4, 5, 6, 7, 8].map(n => 'color' + n);
  const problem = t => Object.assign(new Error(t), { shown: true });
  const BROKEN = 'This project file is damaged and cannot be opened.';

  // Checks everything, because project files can come from other people. Unknown settings are left out, bad ones get their default.
  function readProject(text, options = globalThis.OPTIONS) {
    if (text.length > LIMIT) throw problem('This project file is too large.');
    let p;
    try {
      p = JSON.parse(text);
    } catch {
      throw problem(BROKEN);
    }
    if (!p || p.format !== FORMAT) throw problem('This is not a ToonPane project file.');
    if (!(p.version >= 1)) throw problem(BROKEN);
    if (p.version > VERSION)
      throw problem(
        'This project was saved with a newer version of ToonPane. Reload the page or update ToonPane, then open it again.',
      );
    const need = ok => {
      if (!ok) throw problem(BROKEN);
    };
    need(p.picture && typeof p.picture.data === 'string' && /^(image\/[\w.+-]+)?$/.test(p.picture.type ?? ''));
    let bytes;
    try {
      bytes = fromBase64(p.picture.data);
    } catch {
      throw problem(BROKEN);
    }
    const items = options.flatMap(g => g.items),
      values = {},
      fits = {},
      auto = {};
    for (const i of items) {
      const v = p.values?.[i.id];
      values[i.id] = valid(i, v) ? v : i.value;
      if (['mode', 'invert', 'ignoreFills'].includes(i.id))
        fits[i.id] = valid(i, p.fits?.[i.id]) ? p.fits[i.id] : i.value;
    }
    for (const k of ['sensitivity', 'outlineExtra', 'magnetCount', 'loopLevel', 'size', ...COLOR_SLOTS])
      auto[k] = p.auto?.[k] !== false;
    const steps = (list, masks, strokes) => {
      need(Array.isArray(list) && list.length <= STEPS);
      return list.map(s => {
        need(s && typeof s === 'object');
        if (s.runs) {
          need(masks.includes(s.type) && Array.isArray(s.runs) && s.runs.every(r => Number.isInteger(r) && r >= 0));
          need(
            [s.w, s.h].every(v => Number.isInteger(v) && v > 0 && v <= 1000) &&
              s.runs.reduce((a, b) => a + b, 0) === s.w * s.h,
          );
          const color = s.color ?? [255, 255, 255];
          need(
            Array.isArray(color) && color.length === 3 && color.every(c => Number.isInteger(c) && c >= 0 && c <= 255),
          );
          return { type: s.type, color, w: s.w, h: s.h, runs: Uint32Array.from(s.runs) };
        }
        need(
          strokes.includes(s.type) &&
            Array.isArray(s.points) &&
            s.points.length > 0 &&
            s.points.every(q => Array.isArray(q) && q.length === 2 && q.every(number)),
        );
        need(s.type === 'lasso' || (number(s.width) && s.width > 0));
        return { type: s.type, width: s.width, points: s.points };
      });
    };
    const simple = p.simple ?? [];
    need(
      Array.isArray(simple) &&
        simple.length <= STEPS &&
        simple.every(s => s && ['merge', 'fill', 'keep'].includes(s.type) && number(s.x) && number(s.y)),
    );
    const paint = p.paint ?? [];
    need(
      Array.isArray(paint) &&
        paint.length <= STEPS &&
        paint.every(
          s => s && Number.isInteger(s.filament) && s.filament >= 1 && s.filament <= 8 && number(s.x) && number(s.y),
        ),
    );
    return {
      title: typeof p.title === 'string' && p.title.trim() ? p.title.slice(0, 200) : 'Relief picture',
      type: p.picture.type ?? '',
      bytes,
      values,
      fits,
      auto,
      simple: simple.map(({ type, x, y }) => ({ type, x, y })),
      paint: paint.map(({ filament, x, y }) => ({ filament, x, y })),
      cuts: steps(p.cuts ?? [], ['magic', 'lasso', 'wand'], ['rub', 'back']),
      edits: steps(p.edits ?? [], ['part'], ['brush', 'lasso', 'restore']),
    };
  }

  // Settings without those that follow the picture, so that they adapt to the next picture as well
  const chosen = (values, auto, fits) =>
    Object.fromEntries(
      Object.entries(values).filter(
        ([k, v]) => !auto?.[k] && !(['invert', 'ignoreFills'].includes(k) && fits?.[k] === v),
      ),
    );
  const PRESET = 'toonpane-preset',
    PRESET_VERSION = 1;
  const writePreset = ({ values, auto, fits }) =>
    JSON.stringify({
      format: PRESET,
      version: PRESET_VERSION,
      app: globalThis.APP_VERSION,
      settings: chosen(values, auto, fits),
    });
  const isPreset = text => /["“”„]toonpane-preset["“”„]/.test(text.slice(0, 1000));

  // Takes a preset, also with text around it or with curly quotes from a notes app, or the settings of a project file.
  // `skipped` counts settings that this version does not know or that are out of range.
  function readPreset(text, options = globalThis.OPTIONS) {
    if (text.length > LIMIT) throw problem('This preset is too large.');
    let p;
    try {
      p = JSON.parse(
        text
          .slice(text.indexOf('{'), text.lastIndexOf('}') + 1)
          .replace(/[“”„]/g, '"')
          .replace(/\u00a0/g, ' '),
      );
    } catch {
      throw problem('This is not a complete ToonPane preset. Copy the whole text and try again.');
    }
    const project = p?.format === FORMAT;
    if (!project && p?.format !== PRESET) throw problem('This is not a ToonPane preset.');
    if (p.version > (project ? VERSION : PRESET_VERSION))
      throw problem(
        'This preset was saved with a newer version of ToonPane. Reload the page or update ToonPane, then try again.',
      );
    const found = project ? p.values && chosen(p.values, p.auto, p.fits) : p.settings;
    if (!found || typeof found !== 'object') throw problem('This preset is damaged and cannot be used.');
    const items = options.flatMap(g => g.items),
      good = items.filter(i => Object.hasOwn(found, i.id) && valid(i, found[i.id]));
    return {
      settings: Object.fromEntries(good.map(i => [i.id, found[i.id]])),
      skipped: Object.keys(found).length - good.length,
    };
  }

  Object.assign(Core, { COLOR_SLOTS, pack, unpack, writeProject, readProject, writePreset, readPreset, isPreset });
})();
