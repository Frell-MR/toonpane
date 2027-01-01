// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frank Beutell
// User interface, history and picture views; connects everything.
'use strict';
{
  const $ = id => document.getElementById(id),
    KEY = 'toonpane-2';
  const items = OPTIONS.flatMap(g => g.items),
    item = Object.fromEntries(items.map(i => [i.id, i]));
  const picked = n => document.querySelector(`input[name=${n}]:checked`).value;
  // These belong to the current picture or follow it automatically, so they are not remembered
  const PER_PICTURE = [
    'mode',
    'sensitivity',
    'invert',
    'ignoreFills',
    'mainOnly',
    'evenLight',
    'outlineExtra',
    'magnetCount',
    'loopLevel',
    'loopMove1',
    'loopMove2',
    'size',
    'simplify',
    'smooth',
  ];
  // Settings that follow the picture until they are moved by hand
  const SLOTS = Core.COLOR_SLOTS, // colors of filaments 3 and up
    auto = {
      sensitivity: true,
      outlineExtra: true,
      magnetCount: true,
      loopLevel: true,
      size: true,
      ...Object.fromEntries(SLOTS.map(k => [k, true])),
    };
  const SIZE = { normal: 100, max: 200, bookmark: [70, 90] }; // mm; 200 mm including margin fits common print beds
  // Erased areas in picture coordinates, applied in order; the list is replaced on every change so undo can keep old ones
  let edits = [];
  // Cutouts in the source picture, same principle: { type, runs, color } or a “bring back” stroke
  let cuts = [];
  // Choices for single narrow areas, same principle: { type, x, y }
  let simple = [];
  // Filaments chosen for single areas, same principle: { filament, x, y }
  let paint = [];
  const fits = {}; // values chosen automatically for the current picture; they count as its defaults
  const normal = i => (i.id in fits ? fits[i.id] : i.value);
  let W = null,
    viewer = null,
    picture = null,
    title = 'Relief picture',
    model = null,
    timer = 0,
    run = 0;

  // ---------- Controls ----------

  const make = (tag, props = {}, ...kids) => {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...kids);
    return e;
  };
  const helpButton = i => {
    const b = make('button', { type: 'button', className: 'help', textContent: '?', id: 'help-' + i.id });
    b.setAttribute('aria-label', `Help: ${i.label}`);
    b.setAttribute('aria-expanded', 'false');
    b.dataset.tip = i.tip;
    return b;
  };
  const resetButton = i => {
    const b = make('button', { type: 'button', className: 'back', id: 'back-' + i.id });
    b.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3v4h4M3.4 7A5 5 0 1 1 3.6 10.5"/></svg>';
    b.addEventListener('click', () => {
      restore(i);
      commit();
      compute();
      $(i.type === 'choice' ? `${i.id}-${get(i)}` : i.id).focus({ preventScroll: true });
    });
    return b;
  };
  for (const g of OPTIONS) {
    const s = make('section', {}, make('h2', { textContent: g.group }));
    for (const i of g.items) {
      const row = make('div', { className: 'row', id: 'row-' + i.id }),
        label = make('label', { htmlFor: i.id, textContent: i.label }),
        grow = make('span', { className: 'grow' });
      if (i.type === 'choice') {
        const box = make(
          'div',
          { className: 'choice', role: 'radiogroup' },
          ...i.choices.map(([v, t]) =>
            make(
              'label',
              {},
              make('input', { type: 'radio', name: i.id, id: `${i.id}-${v}`, value: v, checked: v === i.value }),
              t,
            ),
          ),
        );
        box.setAttribute('aria-label', i.label);
        row.append(make('span', { className: 'name', textContent: i.label }), helpButton(i), grow, resetButton(i), box);
      } else if (i.type === 'select')
        row.append(
          label,
          helpButton(i),
          grow,
          resetButton(i),
          make(
            'select',
            { id: i.id },
            ...i.choices.map(v => make('option', { value: v, textContent: v + i.unit, selected: v === i.value })),
          ),
        );
      else if (i.type === 'check')
        row.append(
          make('input', { type: 'checkbox', id: i.id, checked: i.value }),
          label,
          helpButton(i),
          grow,
          resetButton(i),
        );
      else if (i.type === 'color')
        row.append(
          label,
          helpButton(i),
          grow,
          resetButton(i),
          make('input', { type: 'color', id: i.id, value: i.value }),
        );
      else {
        const r = make('input', { type: 'range', id: i.id });
        Object.assign(r, { min: i.min, max: i.max, step: i.step });
        r.value = i.value;
        row.append(label, helpButton(i), grow, resetButton(i), make('output', { id: 'out-' + i.id }), r);
      }
      if (i.id === 'baseLayers' || i.id === 'magnet')
        row.append(make('p', { className: 'bubble', id: 'raised-' + i.id, hidden: true }));
      s.append(row);
    }
    $('options').append(s);
  }
  const get = i =>
    i.type === 'choice'
      ? picked(i.id)
      : i.type === 'check'
        ? $(i.id).checked
        : i.type === 'range'
          ? +$(i.id).value
          : $(i.id).value;
  const set = (i, v) => {
    if (i.type === 'choice') {
      const e = $(`${i.id}-${v}`);
      if (e) e.checked = true;
    } else if (i.type === 'check') $(i.id).checked = !!v;
    else $(i.id).value = v;
  };
  const values = () => Object.fromEntries(items.map(i => [i.id, get(i)]));
  const follows = i => !!auto[i.id];
  // With “My filaments”, the colors are settings like any other
  const ownColors = () => get(item.colorMatch) === 'filaments',
    canFollow = i => i.id in auto && !(SLOTS.includes(i.id) && ownColors()),
    matchChanged = () => SLOTS.forEach(k => (auto[k] = !ownColors()));
  // Magnets raise the base until they sit flush. `from` is the number of layers before, 0 if the base is not raised;
  // `own` is set when a thinner base is chosen while the magnets are on, and lasts until they are switched off.
  let raised = { from: 0, to: 0, own: false };
  const layersNeeded = () => Core.flushLayers(get(item.magnetThick), +get(item.layerHeight), +get(item.firstLayer));
  const flush = () => (get(item.magnet) ? Math.min(item.baseLayers.max, layersNeeded()) : 0);
  const fitBase = () => {
    const now = get(item.baseLayers),
      from = raised.from && now === raised.to ? raised.from : now,
      to = flush(),
      own = raised.own && to > 0;
    raised = to > from && !own ? { from, to, own } : { from: 0, to: 0, own };
    set(item.baseLayers, raised.to || from);
  };
  // A saved base is used as it is, also if the magnets stick out of it
  const keepBase = () => (raised = { from: 0, to: 0, own: get(item.baseLayers) < flush() });
  const changed = i => (canFollow(i) ? !auto[i.id] : ((i.id === 'baseLayers' && raised.from) || get(i)) !== normal(i));
  const restore = i => {
    if (i.id === 'mode') auto.sensitivity = true;
    if (canFollow(i)) auto[i.id] = true;
    if (i.id === 'baseLayers') raised = { from: 0, to: 0, own: false };
    set(i, normal(i));
    if (i.id === 'colorMatch') matchChanged();
  };

  // One shared tooltip for hover, keyboard focus and tap
  {
    const tip = $('tip');
    let on = null,
      pinned = false;
    const hide = () => {
      if (on) {
        on.setAttribute('aria-expanded', 'false');
        on.removeAttribute('aria-describedby');
      }
      on = null;
      pinned = false;
      tip.hidden = true;
    };
    const show = b => {
      if (on !== b) hide();
      on = b;
      tip.textContent = b.dataset.tip;
      tip.hidden = false;
      b.setAttribute('aria-expanded', 'true');
      b.setAttribute('aria-describedby', 'tip');
      const r = b.getBoundingClientRect(),
        w = tip.offsetWidth,
        h = tip.offsetHeight;
      tip.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left - 20)) + 'px';
      tip.style.top = (r.bottom + 8 + h > innerHeight - 8 ? Math.max(8, r.top - h - 8) : r.bottom + 8) + 'px';
    };
    for (const b of document.querySelectorAll('.help')) {
      b.addEventListener('pointerenter', e => {
        if (e.pointerType === 'mouse') show(b);
      });
      b.addEventListener('pointerleave', e => {
        if (e.pointerType === 'mouse' && !pinned) hide();
      });
      b.addEventListener('focus', () => {
        if (b.matches(':focus-visible')) show(b);
      });
      b.addEventListener('blur', hide);
      b.addEventListener('click', e => {
        e.stopPropagation();
        if (on === b && pinned) hide();
        else {
          show(b);
          pinned = true;
        }
      });
    }
    addEventListener('click', hide);
    addEventListener('keydown', e => {
      if (e.key === 'Escape') hide();
    });
    addEventListener('scroll', hide, true);
    addEventListener('resize', hide);
  }

  // ---------- State ----------

  const mm = v => +v.toFixed(2) + ' mm';
  // The first layer of the base has its own height
  const heights = () => {
    const h = +$('layerHeight').value,
      f = +$('firstLayer').value,
      base = +$('baseLayers').value,
      colored = +$('colorLayers').value,
      stack = n => +(f + (n - 1) * h).toFixed(3), // from the print bed
      baseHeight = stack(base),
      flat = $('flat').checked,
      // A flat front is printed first, so there the first layer is one of the colored ones
      depth = onBed => (colored >= base ? baseHeight : onBed ? stack(colored) : +(colored * h).toFixed(3));
    return {
      baseHeight,
      colorHeight: depth(flat),
      backHeight: $('bothSides').checked ? depth(!flat) : 0,
      reliefHeight: +($('reliefLayers').value * h).toFixed(3),
      bookmarkHeight: Math.min(baseHeight, stack(+$('bookmarkLayers').value)),
    };
  };
  // Some privacy tools add noise to everything read from a canvas. Then every step after loading works on a wrong picture.
  const canvasWorks = (() => {
    try {
      const n = 24,
        x = make('canvas', { width: n, height: n }).getContext('2d', { willReadFrequently: true }),
        d = x.createImageData(n, n);
      for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : (i * 37 + (i >> 5) * 11) % 256;
      x.putImageData(d, 0, 0);
      const back = x.getImageData(0, 0, n, n).data;
      let sum = 0;
      for (let i = 0; i < back.length; i++) sum += Math.abs(back[i] - d.data[i]);
      return sum / (n * n * 3) <= 3; // tiny changes do no harm
    } catch {
      return false;
    }
  })();
  // Resolved theme color as #rrggbb
  const hex = v => {
    const d = make('i');
    d.style.color = `var(${v})`;
    document.body.append(d);
    const c = getComputedStyle(d)
      .color.match(/[\d.]+/g)
      .slice(0, 3)
      .map(x => Math.round(x).toString(16).padStart(2, '0'))
      .join('');
    d.remove();
    return '#' + c;
  };

  const palette = v => Array.from({ length: v.colors }, (_, i) => v['color' + (i + 1)]);
  // Swatches in the “Color” view and the list of filaments in the printing steps
  const showPalette = v => {
    for (let n = 1; n <= 8; n++) {
      const b = $('f-' + n).parentElement;
      b.hidden = n > v.colors;
      b.firstElementChild.style.background = v['color' + n];
    }
    if (+picked('filament') > v.colors) $('f-1').checked = true;
    const now = picked('filament');
    $('pick-number').textContent = now;
    $('pick').value = v['color' + now];
    $('filament-count').textContent = `${v.colors} filaments`;
    $('fewer').disabled = v.colors <= item.colors.min;
    $('more').disabled = v.colors >= item.colors.max;
    $('filaments').hidden = v.colors < 3;
    $('filaments').replaceChildren(
      ...palette(v).map((c, i) => {
        const s = make('span', { className: 'swatch' });
        s.style.background = c;
        return make('span', {}, s, `${i + 1}: ${c.toUpperCase()}`);
      }),
    );
  };

  const refresh = () => {
    fitBase();
    if (auto.outlineExtra) $('outlineExtra').value = Math.min(2, Math.max(0.6, $('size').value / 100));
    const v = values(),
      h = heights();
    for (const i of items) {
      $('row-' + i.id).hidden = !!i.when && !i.when(v);
      const back = $('back-' + i.id),
        d = normal(i),
        unit = i.show ? i.show(d, v) : d + (i.unit || '');
      back.style.visibility = changed(i) ? '' : 'hidden';
      back.title = `Back to default: ${canFollow(i) ? 'automatic' : i.type === 'choice' ? i.choices.find(c => c[0] === d)[1] : i.type === 'check' ? (d ? 'on' : 'off') : unit}`;
      back.setAttribute('aria-label', `${i.label}. ${back.title}`);
      if (i.type !== 'range') continue;
      let t = i.show ? i.show(v[i.id], v) : v[i.id] + (i.unit || '');
      if (follows(i)) t = `auto (${t})`;
      if (i.id === 'baseLayers') t = `${v.baseLayers} ${v.baseLayers === 1 ? 'layer' : 'layers'}, ${mm(h.baseHeight)}`;
      if (i.id === 'reliefLayers')
        t = `${v.reliefLayers} ${v.reliefLayers === 1 ? 'layer' : 'layers'}, ${mm(h.reliefHeight)}`;
      if (i.id === 'bookmarkLayers') t = `${v[i.id]} ${v[i.id] === 1 ? 'layer' : 'layers'}, ${mm(h.bookmarkHeight)}`;
      if (i.id === 'colorLayers')
        t =
          v.colorLayers < v.baseLayers
            ? `${v.colorLayers} ${v.colorLayers === 1 ? 'layer' : 'layers'}, ${mm(h.colorHeight)}`
            : 'whole base';
      $('out-' + i.id).textContent = t;
    }
    showPalette(v);
    $('raised-baseLayers').hidden = $('raised-magnet').hidden = !raised.from;
    if (raised.from) {
      const why =
        heights().baseHeight - 0.6 < get(item.magnetThick) - 1e-6
          ? ', the most there are. The magnets still stick out.'
          : ' to fit magnets flush.';
      $('raised-baseLayers').textContent = `Raised from ${raised.from} to ${raised.to} layers${why}`;
      $('raised-magnet').textContent = `Base raised to ${raised.to} layers${why}`;
    }
    $('a-back').hidden = !v.magnet && !v.bothSides;
    for (const e of document.querySelectorAll('.lh')) e.textContent = mm(+v.layerHeight);
    for (const e of document.querySelectorAll('.fl')) e.textContent = mm(+v.firstLayer);
    if (viewer) {
      viewer.colors = palette(v);
      viewer.shadow = hex('--shade');
      viewer.redraw();
    }
  };
  const settings = () => {
    const v = values();
    return {
      ...v,
      ...heights(),
      sensitivity: auto.sensitivity ? (v.mode === 'colors' ? 75 : null) : v.sensitivity,
      margin: v.margin < 0 ? 'flush' : v.margin,
      loop: v.loop ? v.loopHole : 0,
      magnet: v.magnet ? v.magnetSize : 0,
      magnetCount: auto.magnetCount ? 0 : v.magnetCount,
      loopLevel: auto.loopLevel ? 0 : v.loopLevel,
      mostLayers: item.baseLayers.max,
      palette: palette(v),
    };
  };
  // Only changed settings are stored, so new defaults reach everyone else
  const remember = () => {
    try {
      const v = { ...values(), ...(raised.from && { baseLayers: raised.from }) };
      for (const i of items)
        if (PER_PICTURE.includes(i.id) || v[i.id] === i.value || (SLOTS.includes(i.id) && !ownColors())) delete v[i.id];
      localStorage.setItem(KEY, JSON.stringify(raised.own ? { ...v, ownBase: true } : v));
    } catch {
      /* storage is blocked: settings last until the page closes */
    }
  };
  try {
    const s = JSON.parse(localStorage.getItem(KEY)) || {};
    for (const i of items) if (i.id in s && !PER_PICTURE.includes(i.id)) set(i, s[i.id]);
    raised.own = !!s.ownBase;
    matchChanged();
  } catch {
    /* storage is blocked or damaged: start with the defaults */
  }

  // ---------- Undo ----------

  // One step per finished change; a new picture starts a new history
  let past = [],
    future = [],
    now = null;
  const snapshot = () => ({ v: values(), auto: { ...auto }, fits: { ...fits }, edits, cuts, simple, paint, raised });
  const same = (a, b) =>
    a.edits === b.edits &&
    a.cuts === b.cuts &&
    a.simple === b.simple &&
    a.paint === b.paint &&
    items.every(i => (i.id in auto && a.auto[i.id] !== b.auto[i.id] ? false : a.v[i.id] === b.v[i.id] || a.auto[i.id]));
  const historyButtons = () => {
    $('undo').disabled = $('undo2').disabled = !past.length;
    $('undo3').disabled = $('undo4').disabled = $('undo5').disabled = !past.length;
    $('unpaint').disabled = !paint.length;
    $('restore-all').disabled = !edits.length;
    $('uncut').disabled = !cuts.length;
    $('redo').disabled = !future.length;
  };
  const commit = () => {
    refresh();
    const s = snapshot();
    remember();
    if (now && !same(now, s)) {
      past.push(now);
      if (past.length > 100) past.shift();
      future = [];
    }
    now = s;
    historyButtons();
  };
  const step = (from, to) => {
    if (!from.length) return;
    to.push(now);
    now = from.pop();
    Object.assign(auto, now.auto);
    Object.assign(fits, now.fits);
    edits = now.edits;
    cuts = now.cuts;
    simple = now.simple;
    paint = now.paint;
    raised = now.raised;
    for (const i of items) set(i, now.v[i.id]);
    refresh();
    remember();
    historyButtons();
    compute();
  };
  const undo = () => step(past, future),
    redo = () => step(future, past);

  // ---------- Cutting out in the source picture ----------

  const cutSize = () => fit(picture.w, picture.h, 1000);
  // All cutouts as one transparent layer: removed pixels carry the color that replaces them
  let layer = { key: null, el: null };
  const cutLayer = () => {
    if (layer.key === cuts) return layer.el;
    const [w, h] = cutSize(),
      el = make('canvas', { width: w, height: h }),
      x = el.getContext('2d', { willReadFrequently: true });
    for (const c of cuts) {
      if (c.type === 'back' || c.type === 'rub') {
        x.save();
        x.strokeStyle = '#fff';
        if (c.type === 'back') x.globalCompositeOperation = 'destination-out';
        x.scale(w / picture.w, h / picture.h);
        drawStroke(x, c);
        x.restore();
        continue;
      }
      const d = x.getImageData(0, 0, w, h),
        m = Core.unpack(c.runs),
        color = [...c.color, 255];
      for (let i = 0; i < m.length; i++) if (m[i]) d.data.set(color, 4 * i);
      x.putImageData(d, 0, 0);
    }
    layer = { key: cuts, el };
    return el;
  };
  const drawStroke = (x, s) => {
    x.lineCap = x.lineJoin = 'round';
    x.beginPath();
    s.points.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p)));
    if (s.points.length === 1) x.lineTo(s.points[0][0] + 0.01, s.points[0][1]);
    x.lineWidth = s.width;
    x.stroke();
  };
  const addCut = c => {
    cuts = c ? [...cuts, c] : [];
    adapt();
    commit();
    drawCutout();
    soon();
  };
  // Shows the picture; a checkerboard marks what was cut away
  const drawCutout = () => {
    if (!picture) return;
    const c = $('editor'),
      [w, h] = cutSize(),
      x = c.getContext('2d');
    c.width = w;
    c.height = h;
    x.putImageData(pixels(picture, ALL, w, h), 0, 0);
    if (!cuts.length) return;
    const d = x.getImageData(0, 0, w, h),
      m = cutLayer().getContext('2d').getImageData(0, 0, w, h).data;
    for (let i = 0; i < w * h; i++)
      if (m[4 * i + 3] > 127 && m[4 * i] + m[4 * i + 1] + m[4 * i + 2] === 765) {
        const v = (((i % w) >> 4) + ((i / w) >> 4)) & 1 ? 226 : 246;
        d.data.set([v, v, v, 255], 4 * i);
      }
    x.putImageData(d, 0, 0);
  };
  const WHITE = [255, 255, 255];
  const cutout = (type, points) => {
    const [w, h] = cutSize(),
      img = pixels(picture, ALL, w, h),
      tolerance = $('tolerance').value * 2.55;
    if (type === 'wand') {
      const [x, y] = [(points[0][0] / picture.w) * w, (points[0][1] / picture.h) * h].map(Math.floor);
      return x < 0 || y < 0 || x >= w || y >= h
        ? null
        : { type, color: WHITE, w, h, runs: Core.pack(Core.wand(img, y * w + x, tolerance)) };
    }
    if (cuts.length) {
      const d = cutLayer().getContext('2d').getImageData(0, 0, w, h).data;
      img.gone = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) img.gone[i] = d[4 * i + 3] > 127 ? 1 : 0;
    }
    let loop = new Uint8Array(w * h).fill(1);
    if (points) {
      const x = make('canvas', { width: w, height: h }).getContext('2d');
      x.scale(w / picture.w, h / picture.h);
      x.beginPath();
      points.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p)));
      x.fill();
      const d = x.getImageData(0, 0, w, h).data;
      loop = loop.map((_, i) => (d[4 * i + 3] > 127 ? 1 : 0));
    }
    const drop = points && picked('side') === 'drop';
    if (type === 'lasso') return { type, color: WHITE, w, h, runs: Core.pack(drop ? loop : loop.map(v => 1 - v)) };
    // Parts to remove often touch the figure, so only the main color along the loop counts as background there
    const s = Core.shrinkWrap(img, loop, tolerance, drop ? 0.6 : 0.95, !points);
    if (!s || (!points && s.inside.every(v => v))) return null;
    return drop
      ? { type, color: s.color, w, h, runs: Core.pack(Core.widen(s.inside, w, h, 2)) }
      : { type, color: WHITE, w, h, runs: Core.pack(s.inside.map(v => 1 - v)) };
  };

  // Busy backgrounds take a second or two, so the browser first gets the chance to paint the busy sign
  let cutTimer = 0;
  const cutLater = (type, points) => {
    if (cutTimer) return;
    const from = picture;
    showBusy('Finding the figure');
    cutTimer = setTimeout(() => {
      cutTimer = 0;
      const c = from === picture && cutout(type, points);
      if (c) return addCut(c);
      drawView();
      compute(); // also ends the busy sign
      if (from === picture)
        say(
          points
            ? 'Nothing stands out here. Draw the loop a little farther outside.'
            : 'No background was found that could be removed.',
        );
    }, 60);
  };

  // ---------- Erasing parts ----------

  // Shows the lines that become relief on top of the faded picture
  let lines = null,
    stroke = null,
    resetZoom = null;
  const zoom = { s: 1, x: 0, y: 0 };
  const drawEditor = () => {
    if (!picture) return;
    const c = $('editor'),
      [w, h] = fit(picture.w, picture.h, 1000),
      o = settings(),
      img = pixels(picture, ALL, w, h);
    lines = Core.findLines(img, o);
    const x = c.getContext('2d'),
      layer = make('canvas', { width: w, height: h }),
      y = layer.getContext('2d'),
      d = y.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      if (lines[i]) d.data.set([26, 26, 26, 255], 4 * i);
      else if (img.erase?.[i]) d.data.set([214, 38, 60, 50], 4 * i);
    }
    y.putImageData(d, 0, 0);
    c.width = w;
    c.height = h;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, w, h);
    x.globalAlpha = 0.3;
    x.drawImage(picture.el, 0, 0, w, h);
    x.globalAlpha = 1;
    x.drawImage(layer, 0, 0);
  };
  // A tapped part also keeps its mask as a canvas, for drawing it at any size
  const withCanvas = e => {
    if (e.type !== 'part') return e;
    const el = make('canvas', { width: e.w, height: e.h }),
      x = el.getContext('2d'),
      d = x.createImageData(e.w, e.h),
      m = Core.unpack(e.runs);
    for (let i = 0; i < m.length; i++) d.data[4 * i + 3] = m[i] * 255;
    x.putImageData(d, 0, 0);
    return { ...e, el };
  };
  const addEdit = e => {
    edits = [...edits, e];
    commit();
    drawEditor();
    soon();
  };
  {
    const c = $('editor'),
      cutting = () => picked('view') === 'cut',
      tool = () =>
        picked({ cut: 'cutter', simple: 'simplifier', color: 'filament', erase: 'tool' }[picked('view')] || 'tool'),
      choosing = () => ['simple', 'color'].includes(picked('view')); // tap areas or draw a frame around them
    const isLoop = t => t === 'lasso' || t === 'magic',
      draw = () => drawView();
    // Pointer position in picture coordinates; the canvas is letterboxed by object-fit
    const at = e => {
      const r = c.getBoundingClientRect(),
        s = Math.min(r.width / c.width, r.height / c.height);
      return [
        ((e.clientX - r.left - r.width / 2) / s / c.width + 0.5) * picture.w,
        ((e.clientY - r.top - r.height / 2) / s / c.height + 0.5) * picture.h,
      ];
    };
    // Zoom and pan move the canvas itself, so pointer positions stay correct
    const fingers = new Map(),
      place = () => {
        const w = c.offsetWidth,
          h = c.offsetHeight;
        zoom.s = Math.min(8, Math.max(1, zoom.s));
        zoom.x = Math.min(0, Math.max(w * (1 - zoom.s), zoom.x));
        zoom.y = Math.min(0, Math.max(h * (1 - zoom.s), zoom.y));
        c.style.transform = zoom.s > 1 ? `translate(${zoom.x}px,${zoom.y}px) scale(${zoom.s})` : '';
        $('zoom-fit').textContent = Math.round(zoom.s * 100) + ' %';
      };
    const zoomBy = (f, x, y) => {
      const v = $('view').getBoundingClientRect(),
        s = Math.min(8, Math.max(1, zoom.s * f)),
        k = s / zoom.s;
      const px = (x ?? v.left + v.width / 2) - v.left - c.offsetLeft,
        py = (y ?? v.top + v.height / 2) - v.top - c.offsetTop;
      zoom.x = px - (px - zoom.x) * k;
      zoom.y = py - (py - zoom.y) * k;
      zoom.s = s;
      place();
    };
    resetZoom = () => {
      Object.assign(zoom, { s: 1, x: 0, y: 0 });
      place();
    };
    c.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        $('ring').hidden = true;
        // Trackpad: pinch zooms, two fingers pan. Mouse wheel: zooms.
        const wheel = e.deltaMode || (!e.deltaX && Math.abs(e.deltaY) >= 100);
        if (e.ctrlKey || e.metaKey || wheel)
          zoomBy(
            Math.exp(-Math.max(-60, Math.min(60, e.deltaMode ? e.deltaY * 20 : e.deltaY)) * (wheel ? 0.004 : 0.01)),
            e.clientX,
            e.clientY,
          );
        else {
          zoom.x -= e.deltaX;
          zoom.y -= e.deltaY;
          place();
        }
      },
      { passive: false },
    );
    $('zoom-in').addEventListener('click', () => zoomBy(1.5));
    $('zoom-out').addEventListener('click', () => zoomBy(1 / 1.5));
    $('zoom-fit').addEventListener('click', () => resetZoom());
    addEventListener('resize', place);
    // Circle in the size of the brush
    const showRing = e => {
      const g = $('ring'),
        on = picture && ['rub', 'back', 'brush', 'restore'].includes(tool());
      g.hidden = !on;
      if (!on) return;
      const r = c.getBoundingClientRect(),
        d = Math.max(4, (width() / picture.w) * c.width * Math.min(r.width / c.width, r.height / c.height));
      Object.assign(g.style, {
        width: d + 'px',
        height: d + 'px',
        left: e.clientX - d / 2 + 'px',
        top: e.clientY - d / 2 + 'px',
      });
    };
    c.addEventListener('pointerleave', () => {
      $('ring').hidden = true;
    });
    addEventListener('keydown', e => {
      if (e.key === 'Escape' && stroke) {
        stroke = null;
        $('frame').hidden = true;
        draw();
      }
    });
    // Frame around several areas; small movements still count as a tap
    const showFrame = e => {
      const [x, y] = stroke.from,
        f = $('frame');
      if (f.hidden && Math.hypot(e.clientX - x, e.clientY - y) < 8) return;
      const v = $('view').getBoundingClientRect(),
        X = Math.min(v.right, Math.max(v.left, e.clientX)),
        Y = Math.min(v.bottom, Math.max(v.top, e.clientY));
      f.hidden = false;
      Object.assign(f.style, {
        left: Math.min(x, X) + 'px',
        top: Math.min(y, Y) + 'px',
        width: Math.abs(X - x) + 'px',
        height: Math.abs(Y - y) + 'px',
      });
    };
    const width = () => ($(cutting() ? 'cut-brush' : 'brush').value / 100) * Math.max(picture.w, picture.h);
    const preview = () => {
      const x = c.getContext('2d'),
        k = c.width / picture.w,
        p = stroke.points,
        n = p.length;
      x.lineCap = x.lineJoin = 'round';
      x.beginPath();
      x.moveTo(...p[Math.max(0, n - 2)].map(v => v * k));
      x.lineTo(p[n - 1][0] * k + 0.01, p[n - 1][1] * k);
      x.lineWidth = isLoop(stroke.type) ? 4 / zoom.s : stroke.width * k;
      x.strokeStyle =
        isLoop(stroke.type) && cutting() && picked('side') === 'keep'
          ? '#1f8a4c'
          : isLoop(stroke.type)
            ? '#d6263c'
            : ['restore', 'back'].includes(stroke.type)
              ? '#8fd3a6'
              : '#f4b8bf';
      x.stroke();
    };
    c.addEventListener('pointerdown', e => {
      if (!picture || e.button) return;
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (fingers.size > 1) {
        if (stroke) {
          stroke = null;
          $('frame').hidden = true;
          draw();
        }
        return;
      } // two fingers zoom
      if (stroke) return;
      const p = at(e);
      say('');
      if (choosing()) {
        c.setPointerCapture(e.pointerId);
        stroke = { id: e.pointerId, type: 'frame', points: [p], from: [e.clientX, e.clientY] };
        return;
      }
      if (tool() === 'wand') {
        const k = cutout('wand', [p]);
        return k ? addCut(k) : undefined;
      }
      if (tool() === 'part') {
        const m = Core.partAt(lines, c.width, c.height, (p[0] / picture.w) * c.width, (p[1] / picture.h) * c.height);
        if (!m.part)
          return say(
            m.reason === 'outline'
              ? 'This line belongs to the main outline. Use “Eraser” or “Lasso” to cut it.'
              : 'There is no line here. Tap closer to the part.',
          );
        return addEdit(withCanvas({ type: 'part', w: c.width, h: c.height, runs: Core.pack(m.part) }));
      }
      c.setPointerCapture(e.pointerId);
      stroke = { id: e.pointerId, type: tool(), width: width(), points: [p] };
      preview();
    });
    c.addEventListener('pointermove', e => {
      showRing(e);
      if (fingers.size > 1 && fingers.has(e.pointerId)) {
        const span = () => {
            const [a, b] = [...fingers.values()];
            return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])];
          },
          [x0, y0, d0] = span();
        fingers.set(e.pointerId, [e.clientX, e.clientY]);
        const [x1, y1, d1] = span();
        zoom.x += x1 - x0;
        zoom.y += y1 - y0;
        return zoomBy(d1 / Math.max(1, d0), x1, y1);
      }
      if (stroke?.id !== e.pointerId) return;
      if (stroke.type === 'frame') return showFrame(e);
      const all = e.getCoalescedEvents?.() || [];
      for (const p of all.length ? all : [e]) {
        stroke.points.push(at(p));
        preview();
      }
    });
    const end = e => {
      fingers.delete(e.pointerId);
      if (e.pointerType !== 'mouse') $('ring').hidden = true;
      if (stroke?.id !== e.pointerId) return;
      const s = stroke;
      stroke = null;
      if (s.type === 'frame') {
        const drawn = !$('frame').hidden;
        $('frame').hidden = true;
        if (e.type === 'pointercancel') return;
        if (picked('view') === 'color')
          return drawn ? paintIn(s.points[0], at(e), +tool()) : paintAt(s.points[0], +tool());
        return drawn ? simplifyIn(s.points[0], at(e), tool()) : simplifyAt(s.points[0], tool(), e.timeStamp);
      }
      if (e.type === 'pointercancel' || (isLoop(s.type) && s.points.length < 3)) return draw();
      if (!cutting()) return addEdit(s);
      if (s.type === 'back' || s.type === 'rub') return addCut(s);
      cutLater(s.type, s.points);
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    const toolChanged = () => {
      $('brush-row').hidden = !['brush', 'restore'].includes(picked('tool'));
      const k = picked('cutter');
      $('cut-brush-row').hidden = !['rub', 'back'].includes(k);
      $('tolerance-row').hidden = !['magic', 'wand'].includes(k);
      $('side').hidden = !isLoop(k);
      c.style.cursor = choosing() || ['part', 'wand'].includes(tool()) ? 'pointer' : 'crosshair';
    };
    for (const t of document.querySelectorAll('input[name=tool],input[name=cutter],input[name=view]'))
      t.addEventListener('change', toolChanged);
    toolChanged();
    $('no-background').addEventListener('click', () => {
      if (picture) cutLater('magic');
    });
    $('uncut').addEventListener('click', () => {
      if (cuts.length) addCut(null);
    });
    $('to-3d').addEventListener('click', () => $('v-3d').click());
    $('restore-all').addEventListener('click', () => {
      if (!edits.length) return;
      edits = [];
      commit();
      drawEditor();
      soon();
    });
  }

  // ---------- Simplifying narrow areas ----------

  // Result of the last run: line mask, areas and their place in the picture
  let traced = null;
  const toPicture = (x, y) => {
    const { a, img, pad } = traced;
    return [(a.x + ((x - pad) / img[0]) * a.w) * picture.w, (a.y + ((y - pad) / img[1]) * a.h) * picture.h];
  };
  const toTrace = (x, y) => {
    const { a, img, pad } = traced;
    return [((x / picture.w - a.x) / a.w) * img[0] + pad, ((y / picture.h - a.y) / a.h) * img[1] + pad];
  };
  // Draws the finished lines and areas. paintArea(k): color of area k as [r, g, b], or nothing for white
  const drawTraced = (line, paintArea) => {
    const x = $('editor').getContext('2d'),
      { m, w, h, areas } = traced,
      layer = make('canvas', { width: w, height: h }),
      y = layer.getContext('2d'),
      d = y.createImageData(w, h),
      colors = [null, ...areas.list.map(g => paintArea(g.k))],
      k = $('editor').width / picture.w;
    for (let i = 0; i < w * h; i++) {
      const c = m[i] ? line : colors[areas.id[i]];
      if (c) d.data.set([...c, 255], 4 * i);
    }
    y.putImageData(d, 0, 0);
    const [x0, y0] = toPicture(0, 0),
      [x1, y1] = toPicture(w, h);
    x.drawImage(layer, x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k);
    return { x, k };
  };
  const clearEditor = () => {
    const c = $('editor'),
      x = c.getContext('2d');
    [c.width, c.height] = fit(picture.w, picture.h, 1400);
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
  };
  // Shows the finished lines; narrow areas are red with a ring, simplified ones carry a green dot, kept ones a gray dot
  const drawSimple = () => {
    clearEditor();
    const n = traced ? traced.narrow.length : 0;
    $('narrow-count').textContent = !+$('warnArea').value
      ? '“Narrow means below” is off.'
      : n
        ? `${n} narrow ${n === 1 ? 'area' : 'areas'}`
        : 'No narrow areas';
    $('simplify-all').disabled =
      !traced || !(n || traced.done.length) || (get(item.simplify) === picked('simplifier') && !simple.length);
    $('simplify-rest').disabled = !n;
    if (!traced) return;
    const { narrow, done } = traced,
      red = new Set(narrow.map(g => g.k)),
      { x, k } = drawTraced([26, 26, 26], a => red.has(a) && [235, 40, 62]);
    const dot = (g, r, paint) => {
      const [X, Y] = toPicture(g.x, g.y);
      x.beginPath();
      x.arc(X * k, Y * k, r, 0, 7);
      paint();
    };
    for (const g of narrow)
      dot(g, 20, () => {
        x.lineWidth = 8;
        x.strokeStyle = '#fff';
        x.stroke();
        x.lineWidth = 4;
        x.strokeStyle = '#d6263c';
        x.stroke();
      });
    for (const g of done)
      dot(g, 9, () => {
        x.fillStyle = g.type === 'keep' ? '#77736a' : '#1f8a4c';
        x.fill();
        x.lineWidth = 3;
        x.strokeStyle = '#fff';
        x.stroke();
      });
  };
  const drawView = () =>
    ({ erase: drawEditor, cut: drawCutout, simple: drawSimple, color: drawColors })[picked('view')]?.();
  // Applies a tool to areas and dots; each { x, y } in the traced picture. Earlier choices for them are replaced.
  const choose = (type, targets) => {
    if (!targets.length) return;
    const { w, h, ppm, areas } = traced,
      area = q => Core.areaAt(areas, w, h, q.x, q.y, ppm);
    const taken = targets.map(q => ({ q, g: areas.list.includes(q) ? q : null }));
    const replaced = s => {
      const [x, y] = toTrace(s.x, s.y),
        g = s.type === 'keep' && area({ x, y });
      return taken.some(t => (t.g ? g === t.g : Math.hypot(t.q.x - x, t.q.y - y) < 0.5 * ppm));
    };
    simple = [
      ...simple.filter(s => !replaced(s)),
      ...targets.map(q => {
        const [x, y] = toPicture(q.x, q.y);
        return { type, x, y };
      }),
    ];
    commit();
    compute();
  };
  let tapped = 0;
  const simplifyAt = (p, type, t) => {
    finish();
    const twice = t - tapped < 400;
    tapped = t; // a double click counts once
    if (!traced || twice) return;
    const { w, h, ppm, areas, narrow, done } = traced,
      [x, y] = toTrace(...p),
      reach = 2.5 * ppm;
    const near = Core.areaAt(areas, w, h, x, y, reach),
      red = narrow.includes(near),
      inside = red && Core.areaAt(areas, w, h, x, y, 0) === near;
    const dot = done
      .filter(d => d.type !== type)
      .map(d => [Math.hypot(d.x - x, d.y - y), d])
      .sort((a, b) => a[0] - b[0])[0];
    if (!inside && dot && dot[0] < reach) choose(type, [dot[1]]);
    else if (red || (near && type !== 'keep')) choose(type, [near]);
    else
      say(
        type === 'keep'
          ? 'Tap a red area to keep it, or a green dot to bring that area back.'
          : 'Tap an area that is enclosed by lines.',
      );
  };
  // Everything marked inside a frame: red areas and dots of other choices
  const simplifyIn = (a, b, type) => {
    finish();
    if (!traced) return;
    const { w, h, areas, narrow, done } = traced,
      p = toTrace(...a),
      q = toTrace(...b),
      cut = (v, n) => Math.min(n - 1, Math.max(0, Math.round(v)));
    const [x0, x1] = [cut(p[0], w), cut(q[0], w)].sort((c, d) => c - d),
      [y0, y1] = [cut(p[1], h), cut(q[1], h)].sort((c, d) => c - d),
      ids = new Set();
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) ids.add(areas.id[y * w + x]);
    const hits = [
      ...narrow.filter(g => ids.has(g.k)),
      ...done.filter(d => d.type !== type && d.x >= x0 && d.x <= x1 && d.y >= y0 && d.y <= y1),
    ];
    if (hits.length) choose(type, hits);
    else say('There is nothing marked inside the frame.');
  };
  // “All” also replaces choices made for single areas, “remaining” leaves them alone
  $('simplify-all').addEventListener('click', () => {
    finish();
    simple = [];
    set(item.simplify, picked('simplifier'));
    commit();
    compute();
  });
  $('simplify-rest').addEventListener('click', () => {
    finish();
    if (!traced) return;
    const t = picked('simplifier');
    if (t === 'keep' || get(item.simplify) !== 'keep') return choose(t, traced.narrow);
    set(item.simplify, t);
    commit();
    compute();
  });
  // ---------- Coloring areas ----------

  // Areas in the color of their filament; those with enough room also show its number
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const drawColors = () => {
    clearEditor();
    if (!traced) return;
    const colors = palette(values()).map(rgb),
      { filament, areas, ppm } = traced,
      { x, k } = drawTraced(colors[1], a => colors[filament[a - 1] - 1]),
      size = 30;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = `700 ${size}px Figtree, system-ui, sans-serif`;
    for (const g of areas.list) {
      const [X, Y] = toPicture(g.x, g.y),
        [X1] = toPicture(g.x + g.width, g.y);
      if ((X1 - X) * k < 1.5 * size || g.width < 3 * ppm) continue;
      const [r, gr, b] = colors[filament[g.k - 1] - 1];
      x.fillStyle = 0.299 * r + 0.587 * gr + 0.114 * b > 140 ? '#000a' : '#fffc';
      x.fillText(filament[g.k - 1], X * k, Y * k);
    }
  };
  // Later choices replace earlier ones in the same area
  const paintAreas = (areas, filament) => {
    const { w, h, ppm } = traced,
      hit = new Set(areas),
      old = s => hit.has(Core.areaAt(traced.areas, w, h, ...toTrace(s.x, s.y), ppm));
    paint = [
      ...paint.filter(s => !old(s)),
      ...areas.map(g => {
        const [x, y] = toPicture(g.x, g.y);
        return { filament, x, y };
      }),
    ];
    commit();
    compute();
  };
  const paintAt = (p, filament) => {
    finish();
    if (!traced) return;
    const { w, h, ppm, areas } = traced,
      g = Core.areaAt(areas, w, h, ...toTrace(...p), 1.5 * ppm);
    if (!g) return say('Tap an area that is enclosed by lines. Everything outside has the color of the base.');
    if (traced.filament[g.k - 1] !== filament) paintAreas([g], filament);
  };
  // A frame takes the areas whose middle it contains, so that a large area around them keeps its color
  const paintIn = (a, b, filament) => {
    finish();
    if (!traced) return;
    const p = toTrace(...a),
      q = toTrace(...b),
      between = (v, i) => v >= Math.min(p[i], q[i]) && v <= Math.max(p[i], q[i]),
      hits = traced.areas.list.filter(g => between(g.x, 0) && between(g.y, 1));
    if (hits.length) paintAreas(hits, filament);
    else paintAt(a, filament); // a tap with a slip of the pointer
  };
  $('unpaint').addEventListener('click', () => {
    if (!paint.length) return;
    paint = [];
    commit();
    compute();
  });
  // The color field works on the setting of the chosen filament
  for (const type of ['input', 'change'])
    $('pick').addEventListener(type, () => {
      const e = $('color' + picked('filament'));
      e.value = $('pick').value;
      e.dispatchEvent(new Event(type, { bubbles: true }));
    });
  for (const e of document.querySelectorAll('input[name=filament]')) {
    e.addEventListener('change', () => showPalette(values()));
    e.parentElement.addEventListener('pointerdown', () => {
      if (e.checked) e.parentElement.addEventListener('click', () => $('pick').click(), { once: true });
    });
  }
  for (const [id, d] of [
    ['fewer', -1],
    ['more', 1],
  ])
    $(id).addEventListener('click', () => {
      set(item.colors, get(item.colors) + d);
      if (d > 0) $('f-' + get(item.colors)).checked = true;
      commit();
      compute();
    });
  for (const t of document.querySelectorAll('input[name=simplifier]')) t.addEventListener('change', () => drawView());
  // Scrolls the settings to one of them and marks it for a moment
  const jump = id => {
    const row = $('row-' + id);
    row.scrollIntoView({
      block: 'center',
      behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth',
    });
    row.classList.remove('mark');
    void row.offsetWidth;
    row.classList.add('mark');
    row.querySelector('input,select').focus({ preventScroll: true });
  };
  const showNarrow = () => {
    $('v-simple').click();
    if (!matchMedia('(max-width:760px)').matches) jump('simplify');
  };
  // Names of settings and views in a note become links to them
  const noteItem = n => {
    const li = make('li'),
      link = (t, go) => {
        const b = make('button', { type: 'button', className: 'link', textContent: t });
        b.addEventListener('click', go);
        return b;
      };
    if (typeof n !== 'string') {
      li.append(n.text + ' ', link(n.link, n.go));
      return li;
    }
    for (const part of n.split(/(“[^”]+”)/)) {
      const name = part.slice(1, -1),
        i = part[0] === '“' && items.find(i => i.label === name),
        view = part[0] === '“' && { 'Cut out': 'v-cut', Erase: 'v-erase', Color: 'v-color' }[name];
      li.append(
        i && (!i.when || i.when(values()))
          ? link(name, () => jump(i.id))
          : view
            ? link(name, () => $(view).click())
            : part,
      );
    }
    return li;
  };

  // ---------- Picture to model ----------

  let sending = false; // a 3MF is on its way to Prusa
  const handoffButtons = () => {
    $('to-prusaslicer').disabled = $('to-easyprint').disabled = sending || !model || !canvasWorks;
  };

  const say = (...t) => $('status').replaceChildren(...t);
  // Erased areas within the same section, 1 = erased
  const erased = (a, w, h) => {
    const c = make('canvas', { width: w, height: h }),
      x = c.getContext('2d', { willReadFrequently: true });
    x.setTransform(w / a.w / picture.w, 0, 0, h / a.h / picture.h, (-a.x / a.w) * w, (-a.y / a.h) * h);
    x.lineCap = x.lineJoin = 'round';
    for (const e of edits) {
      x.globalCompositeOperation = e.type === 'restore' ? 'destination-out' : 'source-over';
      if (e.type === 'part') {
        x.drawImage(e.el, 0, 0, picture.w, picture.h);
        continue;
      }
      x.beginPath();
      e.points.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p)));
      if (e.type === 'lasso') {
        x.closePath();
        x.fill();
      } else {
        if (e.points.length === 1) x.lineTo(e.points[0][0] + 0.01, e.points[0][1]);
        x.lineWidth = e.width;
        x.stroke();
      }
    }
    const d = x.getImageData(0, 0, w, h).data,
      m = new Uint8Array(w * h);
    for (let i = 0; i < m.length; i++) m[i] = d[4 * i + 3] > 127 ? 1 : 0;
    return m;
  };
  // Section of the picture as w×h pixels, transparent areas become white
  const pixels = (p, a, w, h, whole) => {
    const c = make('canvas', { width: w, height: h }),
      x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff';
    x.fillRect(0, 0, w, h);
    x.imageSmoothingQuality = 'high';
    x.drawImage(p.el, a.x * p.w, a.y * p.h, a.w * p.w, a.h * p.h, 0, 0, w, h);
    if (cuts.length && !whole) {
      const l = cutLayer();
      x.drawImage(l, a.x * l.width, a.y * l.height, a.w * l.width, a.h * l.height, 0, 0, w, h);
    }
    const img = x.getImageData(0, 0, w, h);
    if (edits.length) img.erase = erased(a, w, h);
    return img;
  };
  const ALL = { x: 0, y: 0, w: 1, h: 1 };
  const fit = (w, h, n) => {
    const s = n / Math.max(w, h);
    return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))];
  };

  // Settings that change only the colors, the magnets or the height: the lines and the size can stay
  const NOT_TRACED = [
      'colors',
      'colorMatch',
      'colorLayers',
      'color1',
      'color2',
      ...SLOTS,
      'magnet',
      'magnetSize',
      'magnetThick',
      'magnetCount',
      'baseLayers',
      'reliefLayers',
      'flat',
      'bothSides',
      'bookmarkLength',
      'bookmarkWidth',
      'bookmarkLayers',
    ],
    traceKey = () => {
      const v = values();
      for (const k in auto) if (auto[k]) v[k] = 'auto';
      v.inColor = v.colors > 2; // then small gaps between different colors are closed
      for (const k of NOT_TRACED) delete v[k];
      return JSON.stringify(v);
    };
  let kept = null; // what the last calculation found, for the next one that changes only colors or magnets
  const calculate = () => {
    let o = settings();
    const notes = [];
    try {
      const key = traceKey(),
        again =
          kept?.key === key &&
          kept.picture === picture &&
          kept.cuts === cuts &&
          kept.edits === edits &&
          kept.simple === simple;
      const a = again ? kept.a : Core.findMotif(pixels(picture, ALL, ...fit(picture.w, picture.h, 420)), o);
      let k = null;
      traced = null;
      // Finds the filament of every area, then builds the parts
      const build = (t, img) => {
        // Also the background counts, for example bright clouds, even if it was cut out
        picture.white ??= [Core.whitePoint(pixels(picture, ALL, ...fit(picture.w, picture.h, 420), true))];
        o.white = picture.white[0];
        t.colors = Core.colorAreas(
          img,
          t.relief,
          o,
          paint.map(s => ({
            filament: s.filament,
            x: ((s.x / picture.w - a.x) / a.w) * img.width + t.relief.pad,
            y: ((s.y / picture.h - a.y) / a.h) * img.height + t.relief.pad,
          })),
        );
        SLOTS.forEach((k, i) => {
          if (auto[k]) set(item[k], t.colors.suggested[i] ?? item[k].value);
        });
        o.palette = palette(values());
        return Core.buildParts(W, t.rings, o, t.colors.fills);
      };
      if (a) {
        const crop = n => pixels(picture, a, ...fit(a.w * picture.w, a.h * picture.h, Math.round(n)));
        let img = kept?.img;
        const trace = () => {
            img = crop(Math.min(1400, Math.max(700, o.size * 9)));
            return Core.traceLines(
              img,
              o,
              simple.map(s => ({ type: s.type, x: (s.x / picture.w - a.x) / a.w, y: (s.y / picture.h - a.y) / a.h })),
            );
          },
          resize = v => {
            $('size').value = v;
            refresh();
            o = settings();
          };
        const need = again ? kept.need : Math.max(SIZE.normal, 5 * Math.ceil(Core.sizeForDetails(crop(900), o) / 5)),
          best = o.bookmark
            ? Math.min(SIZE.bookmark[1], Math.max(SIZE.bookmark[0], need > SIZE.normal ? need : 0))
            : Math.min(SIZE.max, need);
        if (auto.size && !again) resize(best);
        let t = again ? kept.t : trace();
        if (auto.sensitivity) $('sensitivity').value = t.sensitivity;
        if (t.rings.length) k = build(t, img);
        // Outline, margin and hanging loop count as well
        for (
          let n = 0, over;
          auto.size && !o.bookmark && k && n < 3 && (over = Math.max(k.size[0], k.size[1]) / SIZE.max) > 1;
          n++
        ) {
          resize(5 * Math.floor(o.size / over / 5));
          t = trace();
          k = build(t, img);
        }
        kept = { key, picture, cuts, edits, simple, a, img, need, t };
        if (auto.size && o.size > SIZE.normal)
          notes.push(`Size set to ${o.size} mm so that fine details print cleanly.`);
        if (!auto.size && o.size < need && !o.bookmark)
          notes.push(`Fine details may merge at ${o.size} mm. Suggested: ${need} mm.`);
        if (o.bookmark && need > SIZE.normal)
          notes.push('This picture has fine details that may merge at the size of a bookmark.');
        notes.push(...t.notes);
        const filament = t.colors?.filament || []; // no lines are left: nothing to color
        traced = { ...t.relief, a, img: [img.width, img.height], filament };
        const unused = o.palette.length - new Set([1, 2, ...filament]).size;
        if (k && o.palette.length > 2 && unused && !ownColors())
          notes.push(
            unused === o.palette.length - 2
              ? 'No area of this picture has a color of its own. Open “Color” and choose a filament for each area.'
              : `${unused === 1 ? '1 filament is' : unused + ' filaments are'} not used, because the picture has fewer colors. Open “Color” to use ${unused === 1 ? 'it' : 'them'}.`,
          );
        const n = traced.narrow.length;
        if (n)
          notes.push({
            text: `${n === 1 ? '1 area is' : n + ' areas are'} narrower than ${o.warnArea} mm, so hard to color in.`,
            link: 'Show and simplify',
            go: showNarrow,
          });
        if (!isPlain()) notes.push('The background is not plain. Remove it in “Cut out” if it should not be printed.');
        if (t.coverage > 0.6 && o.mode === 'lines')
          notes.push('More than half of the motif turns black. Lower “Sensitivity” or switch “Light lines on dark”.');
        if (Math.max(a.w * picture.w, a.h * picture.h) < 250 && !picture.svg)
          notes.push('The picture has few pixels, so lines may look uneven.');
      }
      model = k;
      viewer?.setModel(k);
      if (auto.magnetCount) $('magnetCount').value = k?.magnets.length || 1;
      if (auto.loopLevel && k?.loopLevel) $('loopLevel').value = k.loopLevel;
      if (k) {
        notes.unshift(...k.notes);
        if (Math.max(k.size[0], k.size[1]) > 250)
          notes.push('Larger than 250 mm. This barely fits or does not fit on a 256 mm build plate.');
        $('dims').textContent = `${Math.round(k.size[0])} × ${Math.round(k.size[1])} × ${mm(k.size[2])}`;
        const g = k.parts.map(p => Math.ceil(p.volume * 0.00124)),
          layers = Math.min(o.colorLayers, o.baseLayers);
        // Every colored layer uses all its filaments. Raised lines come last and need one more change.
        const surfaces = k.through ? o.baseLayers : layers * (o.flat + o.bothSides),
          changes = surfaces * (k.surfaceInks - 1) + (o.flat ? 0 : 1 + (k.through ? 0 : layers * (k.inks - 1)));
        $('info').textContent =
          changes > 1
            ? `Solid PLA: up to ${g.reduce((a, b) => a + b)} g in ${g.length} filaments. About ${changes} filament changes`
            : `Solid PLA: up to ${g[0]} g for the base and ${g[1]} g for the relief`;
        const m = k.magnets.length;
        if (m) $('info').textContent += `. ${m} ${m === 1 ? 'magnet' : 'magnets'}, ${o.magnet} × ${o.magnetThick} mm`;
      } else {
        $('empty').textContent =
          'No lines found. Raise “Sensitivity” or choose “Color areas”.' +
          (edits.length ? ' Or bring erased parts back.' : '');
        $('dims').textContent = '–';
        $('info').textContent = '';
      }
    } catch (e) {
      console.error(e);
      model = null;
      viewer?.setModel(null);
      $('empty').textContent = 'No model could be made with these settings. Please change one of them.';
    }
    $('empty').hidden = !!model || picked('view') !== '3d';
    $('save').disabled = !model || !canvasWorks;
    handoffButtons();
    if (!viewer)
      notes.unshift('This browser cannot show the 3D preview (WebGL2 is missing). The 3MF download still works.');
    if (!canvasWorks)
      notes.unshift(
        'This browser changes picture data to prevent tracking, so the model would be wrong. Allow canvas access for this page in the privacy settings of the browser, then reload the page.',
      );
    if (picked('view') !== '3d') drawView();
    $('notes').replaceChildren(...notes.map(noteItem));
    refresh();
  };
  // The work blocks the page, so the browser first gets the chance to paint the busy sign. The sign waits 0.5 s before it appears;
  // that is a style animation, which keeps running while the page is blocked. The check mark follows only if the sign was seen.
  const busy = { next: 0, frame: 0, from: 0, end: 0 },
    SHOW = 500,
    CHECK = 3000;
  const showBusy = text => {
    const b = $('busy');
    clearTimeout(busy.end);
    if (!busy.from) {
      busy.from = performance.now();
      b.className = 'work';
    }
    b.firstElementChild.textContent = text;
  };
  const compute = () => {
    if (!W || !picture) return;
    showBusy('Updating preview');
    cancelAnimationFrame(busy.frame);
    clearTimeout(busy.next);
    busy.frame = requestAnimationFrame(() => {
      clearTimeout(busy.next);
      busy.next = setTimeout(finish);
    });
    busy.next = setTimeout(finish, 100); // hidden tabs do not paint
  };
  const finish = () => {
    if (!busy.next) return;
    cancelAnimationFrame(busy.frame);
    clearTimeout(busy.next);
    busy.next = 0;
    // Whatever goes wrong, the sign must not turn forever
    let failed = false;
    try {
      calculate();
    } catch (e) {
      failed = true;
      console.error(e);
      say(`The preview could not be updated (${e.message}). Please reload the page.`);
    }
    // A short pause, so that the check mark does not flash while a slider is still moving
    busy.end = setTimeout(() => {
      const seen = !failed && performance.now() - busy.from > SHOW + 150,
        b = $('busy');
      busy.from = 0;
      b.className = seen ? 'done' : '';
      b.firstElementChild.textContent = seen ? 'Preview updated' : '';
      if (seen)
        busy.end = setTimeout(() => {
          b.className = '';
          b.firstElementChild.textContent = '';
        }, CHECK);
    }, 150);
  };
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(compute, 120);
  };

  // Whether the background has one color; cutouts and undo change that
  let plain = {};
  const isPlain = () => {
    if (plain.picture !== picture || plain.cuts !== cuts)
      plain = { picture, cuts, value: Core.plainBorder(pixels(picture, ALL, ...fit(picture.w, picture.h, 700))) };
    return plain.value;
  };
  // Chooses settings that depend on the picture and its cutouts. Values changed by hand stay.
  const adapt = fresh => {
    const p = pixels(picture, ALL, 40, 40).data,
      old = { invert: normal(item.invert), ignoreFills: normal(item.ignoreFills) };
    let r = 0;
    // Dark border: probably light lines on a dark background
    for (let i = 0; i < 40; i++)
      for (const q of [i, 1560 + i, 40 * i, 40 * i + 39]) r += (p[4 * q] + p[4 * q + 1] + p[4 * q + 2]) / 3;
    fits.invert = r / 160 < 90;
    const img = pixels(picture, ALL, ...fit(picture.w, picture.h, 700));
    fits.ignoreFills = Core.looksColored(img, fits.invert);
    for (const k of ['invert', 'ignoreFills']) if (fresh || get(item[k]) === old[k]) set(item[k], fits[k]);
  };
  // Browsers do not agree on the size of an SVG without width and height and cut it out in the wrong place, so it gets both
  const withSize = async blob => {
    if (!/svg/.test(blob.type)) return blob;
    const doc = new DOMParser().parseFromString(await blob.text(), 'image/svg+xml'),
      e = doc.documentElement,
      fixed = k => /^\s*[\d.]+\s*(px|pt|pc|mm|cm|in)?\s*$/.test(e.getAttribute(k) || ''),
      [, , w, h] = (e.getAttribute('viewBox') || '')
        .trim()
        .split(/[\s,]+/)
        .map(Number);
    if (e.nodeName !== 'svg' || (fixed('width') && fixed('height')) || !(w > 0 && h > 0)) return blob;
    e.setAttribute('width', (1000 * w) / Math.max(w, h));
    e.setAttribute('height', (1000 * h) / Math.max(w, h));
    return new Blob([new XMLSerializer().serializeToString(doc)], { type: blob.type });
  };
  // `project`: a checked project whose settings and steps replace the automatic ones
  const load = async (blob, name, mode, project) => {
    const id = ++run;
    say('');
    const url = URL.createObjectURL(await withSize(blob)),
      el = new Image();
    try {
      el.src = url;
      await el.decode();
    } catch {
      URL.revokeObjectURL(url);
      if (id === run) say('The browser cannot read this picture. Save it as PNG or JPG and try again.');
      return false;
    }
    if (id !== run) {
      URL.revokeObjectURL(url);
      return false;
    }
    const svg = /svg/.test(blob.type),
      w = el.naturalWidth || 1000,
      h = el.naturalHeight || 1000,
      s = svg ? Math.max(1, 1600 / Math.max(w, h)) : 1;
    if (s > 1) {
      el.width = w * s;
      el.height = h * s;
    }
    if (project?.cuts.some(c => c.runs && String([c.w, c.h]) !== String(fit(w, h, 1000)))) {
      URL.revokeObjectURL(url);
      say('This project does not fit its picture and cannot be opened.');
      return false;
    }
    if (picture) URL.revokeObjectURL(picture.url);
    else {
      // The first picture: now there is something to show and to save
      if (W) $('empty').textContent = 'Preparing preview …';
      $('save-project').disabled = false;
      for (const v of document.querySelectorAll('input[name=view]')) v.disabled = false;
    }
    picture = { el, w, h, url, svg, blob };
    title = name;
    edits = [];
    cuts = [];
    simple = [];
    paint = [];
    resetZoom();
    auto.sensitivity = auto.size = true;
    matchChanged();
    fits.mode = mode || 'lines';
    set(item.mode, fits.mode);
    adapt(true);
    for (const k of ['mainOnly', 'evenLight', 'simplify', 'smooth', 'loopMove1', 'loopMove2'])
      set(item[k], item[k].value);
    if (project) {
      Object.assign(fits, project.fits);
      Object.assign(auto, project.auto);
      cuts = project.cuts;
      simple = project.simple;
      paint = project.paint;
      edits = project.edits.map(withCanvas);
      for (const i of items) set(i, project.values[i.id]);
      keepBase();
      remember();
    }
    past = [];
    future = [];
    now = snapshot();
    historyButtons();
    refresh();
    // A new picture is cleaned up first; a project was already
    if (!project) {
      $('v-cut').click();
      drawCutout(); // the click does nothing if this view was already open
    }
    compute();
    return true;
  };
  // Settings missing in the preset go back to automatic or default. Cutouts and erased parts of the picture stay.
  const usePreset = text => {
    if (!picture) {
      say('Choose a picture first, then load the preset.');
      return false;
    }
    try {
      const { settings: s, skipped } = Core.readPreset(text);
      items.forEach(restore);
      for (const i of items)
        if (i.id in s) {
          set(i, s[i.id]);
          if (i.id in auto) auto[i.id] = false;
          if (i.id === 'colorMatch') matchChanged();
        }
      if ('baseLayers' in s) keepBase();
      $('preset-text').hidden = true;
      $('preset-text').value = '';
      commit();
      compute();
      say(
        'Preset loaded. “Undo” brings your previous settings back.' +
          (skipped
            ? ` Left out because this version cannot use them: ${skipped} ${skipped === 1 ? 'setting' : 'settings'}.`
            : ''),
      );
      return true;
    } catch (e) {
      if (!e.shown) console.error(e);
      say(e.shown ? e.message : 'The preset could not be loaded.');
      return false;
    }
  };
  const askPreset = (value, hint) => {
    const t = $('preset-text');
    t.hidden = false;
    t.value = value;
    t.focus();
    t.select();
    say(hint);
  };
  const openProject = async f => {
    try {
      if (f.size > 100e6) return say('This project file is too large.');
      const text = await f.text();
      if (Core.isPreset(text)) return usePreset(text);
      const p = Core.readProject(text);
      if (await load(new Blob([p.bytes], { type: p.type }), p.title, p.values.mode, p)) say('Project opened.');
    } catch (e) {
      if (!e.shown) console.error(e);
      say(e.shown ? e.message : 'The project could not be opened.');
    }
  };
  const fromFile = async f => {
    if (!f) return;
    if (/json/.test(f.type) || /\.json$/i.test(f.name || '')) return openProject(f);
    if (f.type && !f.type.startsWith('image/')) return say('This is not a picture. Use PNG, JPG, WebP or SVG.');
    await load(f, (f.name || '').replace(/\.[^.]+$/, '') || 'Relief picture');
  };

  // ---------- Events ----------

  $('options').addEventListener('input', e => {
    const id = e.target.name || e.target.id;
    if (id in auto) auto[id] = false;
    if (id === 'mode') auto.sensitivity = true;
    if (id === 'baseLayers') keepBase();
    if (id === 'colorMatch') matchChanged();
    refresh();
    remember();
    // A new color for an area changes only its look and its name, all others can change which areas match
    if (!SLOTS.includes(id) || ownColors()) soon();
    else {
      renameColors();
      drawView();
    }
  });
  // Sliders report every movement as input, but the finished change only once
  $('options').addEventListener('change', commit);
  $('reset').addEventListener('click', () => {
    items.forEach(restore);
    commit();
    compute();
  });
  $('undo').addEventListener('click', undo);
  $('undo2').addEventListener('click', undo);
  $('undo3').addEventListener('click', undo);
  $('undo4').addEventListener('click', undo);
  $('undo5').addEventListener('click', undo);
  $('redo').addEventListener('click', redo);
  addEventListener('keydown', e => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.target === $('preset-text')) return;
    const k = e.key.toLowerCase();
    if (k === 'z' || (k === 'y' && !e.shiftKey)) {
      e.preventDefault();
      (k === 'y' || e.shiftKey ? redo : undo)();
    }
  });
  $('start').addEventListener('click', () => $('file').click());
  $('file').addEventListener('change', e => {
    fromFile(e.target.files[0]);
    e.target.value = '';
  });
  addEventListener('dragover', e => {
    e.preventDefault();
    document.body.classList.add('dragging');
  });
  addEventListener('dragleave', e => {
    if (!e.relatedTarget) document.body.classList.remove('dragging');
  });
  addEventListener('drop', e => {
    e.preventDefault();
    document.body.classList.remove('dragging');
    fromFile(e.dataTransfer.files[0]);
  });
  addEventListener('paste', e => {
    const f = [...e.clipboardData.files].find(x => x.type.startsWith('image/'));
    if (f) {
      e.preventDefault();
      return fromFile(f);
    }
    const text = e.clipboardData.getData('text');
    if (text && (e.target === $('preset-text') || Core.isPreset(text))) {
      e.preventDefault();
      usePreset(text);
    }
  });
  for (const v of document.querySelectorAll('input[name=view]'))
    v.addEventListener('change', () => {
      const s = picked('view'),
        flat = s !== '3d';
      $('editor').hidden = $('zoom').hidden = $('to-3d').hidden = !flat;
      $('angles').hidden = flat;
      $('tools').hidden = s !== 'erase';
      $('cutter').hidden = s !== 'cut';
      $('simplifier').hidden = s !== 'simple';
      $('painter').hidden = s !== 'color';
      $('gl').hidden = $('notes').hidden = flat;
      $('empty').hidden = flat || !!model;
      say('');
      $('editor').setAttribute(
        'aria-label',
        s === 'cut'
          ? 'Your picture, circle or tap to cut out'
          : s === 'simple'
            ? 'Finished lines with narrow areas in red, tap an area or draw a frame around several to simplify them'
            : s === 'color'
              ? 'Areas in the colors of their filaments, tap an area or draw a frame around several to change them'
              : 'Lines of the picture, tap or paint to erase',
      );
      drawView();
    });
  $('a-top').addEventListener('click', () => viewer?.view(0, 0));
  $('a-tilted').addEventListener('click', () => viewer?.view(...viewer.home));
  $('a-back').addEventListener('click', () => viewer?.view(Math.PI, 3.1));

  // The part names hold the color, so that it is easy to find the right filament in the slicer
  const renameColors = () => {
    for (const p of model?.parts || [])
      if (p.filament > 2) p.name = `Color ${p.filament} ${$('color' + p.filament).value.toUpperCase()}`;
  };
  const fileName = ending =>
    (title
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'Relief-picture') + ending;
  const saveFile = async (b, ending, content) => {
    b.disabled = true;
    say('');
    const file = fileName(ending);
    try {
      const blob = await content();
      const a = make('a', { href: URL.createObjectURL(blob), download: file });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      say(`${file} saved.`);
    } catch (e) {
      say('The download did not work. Please try again.');
      console.error(e);
    } finally {
      b.disabled = b === $('save') && (!model || !canvasWorks);
    }
  };
  $('save').addEventListener('click', () => {
    finish();
    if (model && canvasWorks) saveFile($('save'), '.3mf', () => Core.make3mf(model, title));
  });
  // Opens the 3MF in a slicer. If the upload takes long, browsers no longer connect the new window with the click and may
  // block it, so the message contains a link as well.
  $('to-prusaslicer').hidden = !Core.hasPrusaSlicer(navigator.userAgent, navigator.maxTouchPoints);
  const openIn = async (key, name) => {
    finish();
    if (!model || !canvasWorks || sending) return;
    sending = true;
    handoffButtons();
    try {
      const file = fileName('.3mf'),
        percent = make('span'),
        cancel = make('button', { type: 'button', className: 'link', textContent: 'Cancel' });
      const job = Core.handOver(await Core.make3mf(model, title), file, p => (percent.textContent = `${p} %`));
      cancel.addEventListener('click', job.cancel);
      say('Sending the 3MF to Prusa … ', percent, ' ', cancel);
      const links = await job.done;
      if (!links) return say('Canceled.');
      const a = make('a', { href: links[key], textContent: `Open ${name}` });
      if (key === 'easyprint') {
        Object.assign(a, { target: '_blank', rel: 'noopener' });
        const w = open(links[key], '_blank');
        if (w) w.opener = null;
        say(w ? 'EasyPrint opens in a new tab. If you do not see it: ' : 'Ready. ', a);
      } else {
        a.click();
        say(
          'PrusaSlicer opens if version 2.6 or newer is installed. If nothing happens: ',
          a,
          ', or download the 3MF.',
        );
      }
    } catch (e) {
      if (!e.shown) console.error(e);
      say(
        `${e.shown ? e.message : `${name} could not be opened.`} Download the 3MF and open it in the slicer instead.`,
      );
    } finally {
      sending = false;
      handoffButtons();
    }
  };
  $('to-prusaslicer').addEventListener('click', () => openIn('prusaslicer', 'PrusaSlicer'));
  $('to-easyprint').addEventListener('click', () => openIn('easyprint', 'EasyPrint'));
  $('save-project').addEventListener('click', () => {
    if (picture)
      saveFile(
        $('save-project'),
        '.toonpane.json',
        async () =>
          new Blob(
            [
              Core.writeProject({
                title,
                type: picture.blob.type,
                bytes: new Uint8Array(await picture.blob.arrayBuffer()),
                values: values(),
                auto,
                fits,
                cuts,
                edits,
                simple,
                paint,
              }),
            ],
            { type: 'application/json' },
          ),
      );
  });
  $('open-project').addEventListener('click', () => $('project-file').click());
  $('project-file').addEventListener('change', e => {
    const f = e.target.files[0];
    if (f) openProject(f);
    e.target.value = '';
  });

  const preset = () => Core.writePreset({ values: values(), auto, fits });
  $('copy-preset').addEventListener('click', async () => {
    const text = preset();
    try {
      await navigator.clipboard.writeText(text);
      $('preset-text').hidden = true;
      say('Preset copied. Paste it into a note or a message to keep it.');
    } catch {
      askPreset(
        text,
        'The browser does not allow copying here. The preset is selected in the text field, copy it from there.',
      );
    }
  });
  $('paste-preset').addEventListener('click', async () => {
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch {
      /* not allowed: ask for the text below */
    }
    if (Core.isPreset(text)) usePreset(text);
    else askPreset('', 'Paste the preset into the text field.');
  });
  $('preset-text').addEventListener('input', e => {
    if (e.inputType !== 'insertText' && /\}\s*$/.test(e.target.value) && Core.isPreset(e.target.value))
      usePreset(e.target.value);
  });
  $('preset-text').addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.value.trim()) {
      e.preventDefault();
      usePreset(e.target.value);
    }
  });
  $('save-preset').addEventListener('click', () =>
    saveFile($('save-preset'), '.toonpane-preset.json', async () => new Blob([preset()], { type: 'application/json' })),
  );
  $('open-preset').addEventListener('click', () => $('preset-file').click());
  $('preset-file').addEventListener('change', async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) usePreset(f.size > 100e6 ? '' : await f.text());
  });

  try {
    viewer = new Viewer($('gl'));
  } catch (e) {
    console.error(e);
    say('This browser cannot show the 3D preview (WebGL2 is missing). The 3MF download still works.');
  }
  const theme = new MutationObserver(refresh);
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', refresh);
  $('version').textContent = `Version ${APP_VERSION}`;
  refresh();
  now = snapshot();
  loadManifold()
    .then(w => {
      W = w;
      compute();
    })
    .catch(e => {
      console.error(e);
      $('empty').textContent = 'The 3D engine could not be loaded. Please use a current browser.';
    });
}
