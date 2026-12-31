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
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="3dmodel" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="text/xml"/></Types>',
    RELS =
      XML +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/parts.3dmodel" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>';
  const esc = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`).replace(/[\u0000-\u001f]/g, ' ');
  const num = v => +v.toFixed(4);

  const OPEN = `${XML}<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"`,
    // Middle of common beds. The slicers move the object if needed.
    BED = { parts: [128, 128], mesh: [125, 105] };

  /* One file for all slicers. They keep the parts of an object together in different ways, so the file holds the
   model twice, and each slicer finds only its own:
   - Bambu Studio and OrcaSlicer follow the link in _rels/.rels to PARTS: one object made of components. The filament
     of each part is in Metadata/model_settings.config ("extruder" = filament number). Do not add color resources
     (basematerials): Bambu Studio would then drop this assignment and open its color dialog instead.
   - PrusaSlicer reads every file that ends in .model, linked or not: MESH, one mesh for the whole object.
     Metadata/Slic3r_PE_model.config says which triangles belong to which part. It reads that list only if the model
     carries its version number. Without a linked .model file it ignores transforms, so the position is part of the
     coordinates. PARTS must not end in .model, otherwise PrusaSlicer loads it as well. */
  const PARTS = '3D/parts.3dmodel',
    MESH = '3D/3dmodel.model';

  const vertex = (v, i, [x, y]) => `<vertex x="${num(v[i] + x)}" y="${num(v[i + 1] + y)}" z="${num(v[i + 2])}"/>`,
    triangle = (t, i, base) => `<triangle v1="${t[i] + base}" v2="${t[i + 1] + base}" v3="${t[i + 2] + base}"/>`,
    mesh = (parts, move) => {
      const vertices = [],
        triangles = [];
      for (const { v, t } of parts) {
        const base = vertices.length;
        for (let i = 0; i < v.length; i += 3) vertices.push(vertex(v, i, move));
        for (let i = 0; i < t.length; i += 3) triangles.push(triangle(t, i, base));
      }
      return `<mesh><vertices>\n${vertices.join('\n')}\n</vertices><triangles>\n${triangles.join('\n')}\n</triangles></mesh>`;
    };

  function asParts({ parts, center }, n) {
    const whole = parts.length + 1,
      [x, y] = BED.parts;
    return [
      [
        PARTS,
        `${OPEN}><metadata name="Title">${n}</metadata><metadata name="Application">ToonPane</metadata><resources>\n` +
          parts
            .map((p, i) => `<object id="${i + 1}" type="model" name="${p.name}">${mesh([p], [0, 0])}</object>`)
            .join('\n') +
          `\n<object id="${whole}" type="model" name="${n}"><components>${parts.map((_, i) => `<component objectid="${i + 1}"/>`).join('')}</components></object></resources><build><item objectid="${whole}" transform="1 0 0 0 1 0 0 0 1 ${num(x - center[0])} ${num(y - center[1])} 0"/></build></model>`,
      ],
      [
        'Metadata/model_settings.config',
        `${XML}<config><object id="${whole}"><metadata key="name" value="${n}"/><metadata key="extruder" value="1"/>${parts
          .map(
            (p, i) =>
              `<part id="${i + 1}" subtype="normal_part"><metadata key="name" value="${p.name}"/><metadata key="extruder" value="${p.filament}"/></part>`,
          )
          .join('')}</object></config>`,
      ],
    ];
  }

  function asMesh({ parts, center }, n) {
    let next = 0;
    const volumes = parts.map(({ t, name, filament }) => {
      const first = next;
      next += t.length / 3;
      return `<volume firstid="${first}" lastid="${next - 1}"><metadata type="volume" key="name" value="${name}"/><metadata type="volume" key="volume_type" value="ModelPart"/><metadata type="volume" key="extruder" value="${filament}"/></volume>`;
    });
    return [
      [
        MESH,
        `${OPEN} xmlns:slic3rpe="http://schemas.slic3r.org/3mf/2017/06"><metadata name="slic3rpe:Version3mf">1</metadata><metadata name="Title">${n}</metadata><metadata name="Application">ToonPane</metadata><resources><object id="1" type="model">${mesh(
          parts,
          BED.mesh.map((b, i) => b - center[i]),
        )}</object></resources><build><item objectid="1"/></build></model>`,
      ],
      [
        'Metadata/Slic3r_PE_model.config',
        `${XML}<config><object id="1" instances_count="1"><metadata type="object" key="name" value="${n}"/><metadata type="object" key="extruder" value="1"/>${volumes.join('')}</object></config>`,
      ],
    ];
  }

  // Turns the model over, so that its front lies on the print bed
  const turn = ({ parts, center: [x, y], size }) => ({
    parts: parts.map(p => ({ ...p, v: p.v.map((c, i) => [-c, c, size[2] - c][i % 3]) })),
    center: [-x, y],
  });

  const make3mf = (model, title) => {
    const n = esc(title);
    if (model.facedown) model = turn(model);
    return zip([['[Content_Types].xml', TYPES], ['_rels/.rels', RELS], ...asParts(model, n), ...asMesh(model, n)]);
  };

  Object.assign(Core, { make3mf });
})();
