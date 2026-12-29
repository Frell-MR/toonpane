// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frank Beutell
// 3D parts to a 3MF file.
// No page access (DOM), so it also runs in Node.js for the tests.
(() => {
  'use strict';

  const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n;
  });

  const crc32 = b => {
    let c = ~0;
    for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
    return ~c >>> 0;
  };

  async function zip(files) {
    const chunks = [],
      dir = [];
    let pos = 0;
    const d = new Date(),
      time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
      date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const [name, text] of files) {
      const nb = new TextEncoder().encode(name),
        raw = new TextEncoder().encode(text);
      let data = raw,
        method = 0;
      if (typeof CompressionStream !== 'undefined')
        try {
          data = new Uint8Array(
            await new Response(
              new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw')),
            ).arrayBuffer(),
          );
          method = 8;
        } catch {
          /* older browser: store uncompressed */
        }
      const head = (sig, offset) => {
        const central = offset !== undefined,
          k = new DataView(new ArrayBuffer(central ? 46 : 30));
        let p = 0;
        const u2 = v => {
            k.setUint16(p, v, true);
            p += 2;
          },
          u4 = v => {
            k.setUint32(p, v, true);
            p += 4;
          };
        u4(sig);
        if (central) u2(20);
        u2(20);
        u2(0x800);
        u2(method);
        u2(time);
        u2(date);
        u4(crc32(raw));
        u4(data.length);
        u4(raw.length);
        u2(nb.length);
        u2(0);
        if (central) {
          u2(0);
          u2(0);
          u2(0);
          u4(0);
          u4(offset);
        }
        return new Uint8Array(k.buffer);
      };
      chunks.push(head(0x04034b50), nb, data);
      dir.push(head(0x02014b50, pos), nb);
      pos += 30 + nb.length + data.length;
    }
    const size = dir.reduce((s, b) => s + b.length, 0),
      e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true);
    e.setUint16(8, files.length, true);
    e.setUint16(10, files.length, true);
    e.setUint32(12, size, true);
    e.setUint32(16, pos, true);
    return new Blob([...chunks, ...dir, new Uint8Array(e.buffer)], { type: 'model/3mf' });
  }

  const XML = '<?xml version="1.0" encoding="UTF-8"?>\n',
    TYPES =
      XML +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="text/xml"/></Types>',
    RELS =
      XML +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>';
  const esc = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`).replace(/[\u0000-\u001f]/g, ' ');
  const num = v => +v.toFixed(4);

  /* One object with one part per color. The filament of each part is stored in Metadata/model_settings.config,
   where Bambu Studio reads it ("extruder" = filament number). Do not add color resources (basematerials):
   Bambu Studio would then drop this assignment and open its color dialog instead. */
  function make3mfBambu(model, title) {
    const n = esc(title),
      ids = model.parts.map((_, i) => i + 1),
      whole = ids.length + 1;
    const obj = (id, { name, v, t }) => {
      const a = [`<object id="${id}" type="model" name="${name}"><mesh><vertices>`];
      for (let i = 0; i < v.length; i += 3)
        a.push(`<vertex x="${num(v[i])}" y="${num(v[i + 1])}" z="${num(v[i + 2])}"/>`);
      a.push('</vertices><triangles>');
      for (let i = 0; i < t.length; i += 3) a.push(`<triangle v1="${t[i]}" v2="${t[i + 1]}" v3="${t[i + 2]}"/>`);
      a.push('</triangles></mesh></object>');
      return a.join('\n');
    };
    const part = (id, p) =>
      `<part id="${id}" subtype="normal_part"><metadata key="name" value="${p.name}"/><metadata key="extruder" value="${p.filament}"/></part>`;
    return zip([
      ['[Content_Types].xml', TYPES],
      ['_rels/.rels', RELS],
      [
        '3D/3dmodel.model',
        XML +
          `<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Title">${n}</metadata><metadata name="Application">ToonPane</metadata><resources>\n` +
          model.parts.map((p, i) => obj(ids[i], p)).join('\n') +
          `\n<object id="${whole}" type="model" name="${n}"><components>${ids.map(i => `<component objectid="${i}"/>`).join('')}</components></object></resources><build><item objectid="${whole}" transform="1 0 0 0 1 0 0 0 1 ${num(128 - model.center[0])} ${num(128 - model.center[1])} 0"/></build></model>`,
      ],
      [
        'Metadata/model_settings.config',
        XML +
          `<config><object id="${whole}"><metadata key="name" value="${n}"/><metadata key="extruder" value="1"/>${model.parts.map((p, i) => part(ids[i], p)).join('')}</object></config>`,
      ],
    ]);
  }

  /* PrusaSlicer has its own way to keep parts together: one mesh for the whole object, and a list in
   Metadata/Slic3r_PE_model.config that says which triangles belong to which part. It reads that list only
   from files that carry its version number. */
  function make3mfPrusa(model, title) {
    const n = esc(title),
      center = [125, 105], // fits the beds of MK4 and Core One; PrusaSlicer moves it if needed
      vertices = [],
      triangles = [],
      volumes = [];
    let base = 0;
    for (const { v, t, name, filament } of model.parts) {
      const first = triangles.length;
      for (let i = 0; i < v.length; i += 3)
        vertices.push(`<vertex x="${num(v[i])}" y="${num(v[i + 1])}" z="${num(v[i + 2])}"/>`);
      for (let i = 0; i < t.length; i += 3)
        triangles.push(`<triangle v1="${t[i] + base}" v2="${t[i + 1] + base}" v3="${t[i + 2] + base}"/>`);
      base += v.length / 3;
      volumes.push(
        `<volume firstid="${first}" lastid="${triangles.length - 1}"><metadata type="volume" key="name" value="${name}"/><metadata type="volume" key="volume_type" value="ModelPart"/><metadata type="volume" key="extruder" value="${filament}"/></volume>`,
      );
    }
    return zip([
      ['[Content_Types].xml', TYPES],
      ['_rels/.rels', RELS],
      [
        '3D/3dmodel.model',
        `${XML}<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:slic3rpe="http://schemas.slic3r.org/3mf/2017/06"><metadata name="slic3rpe:Version3mf">1</metadata><metadata name="Title">${n}</metadata><metadata name="Application">ToonPane</metadata><resources><object id="1" type="model"><mesh><vertices>\n${vertices.join('\n')}\n</vertices><triangles>\n${triangles.join('\n')}\n</triangles></mesh></object></resources><build><item objectid="1" transform="1 0 0 0 1 0 0 0 1 ${num(center[0] - model.center[0])} ${num(center[1] - model.center[1])} 0"/></build></model>`,
      ],
      [
        'Metadata/Slic3r_PE_model.config',
        `${XML}<config><object id="1" instances_count="1"><metadata type="object" key="name" value="${n}"/><metadata type="object" key="extruder" value="1"/>${volumes.join('')}</object></config>`,
      ],
    ]);
  }

  // slicer: 'bambu' (also for OrcaSlicer) or 'prusa'
  const make3mf = (model, title, slicer) => (slicer === 'prusa' ? make3mfPrusa : make3mfBambu)(model, title);

  Object.assign(Core, { make3mf });
})();
