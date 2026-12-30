// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frank Beutell
// Hands a 3MF over to PrusaSlicer or EasyPrint. The only place where ToonPane sends anything, and only after a click.
// Interface: https://slicer.printables.com/developers/import
(() => {
  'use strict';
  const IMPORT = 'https://slicer.printables.com/import',
    HOME = 'https://frell-mr.github.io/toonpane/',
    MOST = 100e6, // bytes the service accepts
    PATIENCE = 180000; // ms

  const problem = m => Object.assign(new Error(m), { shown: true });

  // What the service answers: links for both programs, valid for 30 minutes. Only links to the expected places are used.
  function readAnswer(text) {
    let a = null;
    try {
      a = JSON.parse(text);
    } catch {
      /* not JSON: reported below */
    }
    const links = { easyprint: a?.easyprint_url, prusaslicer: a?.prusaslicer_url };
    if (
      !/^https:\/\/www\.printables\.com\/slice\?/.test(links.easyprint) ||
      !/^prusaslicer:\/\/open\/?\?/.test(links.prusaslicer)
    )
      throw problem('The answer from Prusa was not understood.');
    return links;
  }

  // Sends the file and returns { done, cancel }. `done` resolves to the links, or to null if canceled.
  function handOver(blob, name, progress) {
    const x = new XMLHttpRequest(); // fetch cannot report the progress of an upload
    const done = new Promise((resolve, reject) => {
      if (blob.size > MOST) throw problem('The 3MF is larger than the 100 MB that Prusa accepts.');
      const form = new FormData();
      form.append('file', new File([blob], name, { type: 'model/3mf' }));
      form.append('file_name', name);
      form.append('file_source_name', 'ToonPane');
      form.append('file_source_url', HOME);
      x.upload.onprogress = e => e.lengthComputable && progress(Math.round((100 * e.loaded) / e.total));
      x.onload = () => {
        try {
          if (x.status !== 200) throw problem(`Prusa did not accept the 3MF (error ${x.status}).`);
          resolve(readAnswer(x.responseText));
        } catch (e) {
          reject(e);
        }
      };
      x.onerror = () => reject(problem('Prusa could not be reached.'));
      x.ontimeout = () => reject(problem('Sending the 3MF took too long.'));
      x.onabort = () => resolve(null);
      x.open('POST', IMPORT);
      x.timeout = PATIENCE;
      x.setRequestHeader('Accept', 'application/json');
      x.send(form);
    });
    return { done, cancel: () => x.abort() };
  }

  // There is no PrusaSlicer for phones and tablets; an iPad may call itself a Mac
  const hasPrusaSlicer = (agent, touch) =>
    !/Android|iPhone|iPad|iPod/i.test(agent) && !(/Macintosh/.test(agent) && touch > 1);

  Object.assign(Core, { handOver, readAnswer, hasPrusaSlicer });
})();
