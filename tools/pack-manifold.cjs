// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frell-MR and contributors
// Packs manifold-3d as a classic script with embedded WASM, so that the app runs without a web server.
//   npm pack manifold-3d && tar xzf manifold-3d-*.tgz && node tools/pack-manifold.cjs package
const fs = require('node:fs'),
  path = require('node:path');

const source = process.argv[2];
if (!source) {
  console.error('Usage: node tools/pack-manifold.cjs <folder of the unpacked npm package manifold-3d>');
  process.exit(1);
}
const { version, license } = JSON.parse(fs.readFileSync(path.join(source, 'package.json'), 'utf8'));
let code = fs.readFileSync(path.join(source, 'manifold.js'), 'utf8');
// Parts that only work in a module or in Node.js. If one is missing, the library has changed and needs a look.
for (const [from, to] of [
  [
    'var ENVIRONMENT_IS_NODE=globalThis.process?.versions?.node&&globalThis.process?.type!="renderer"',
    'var ENVIRONMENT_IS_NODE=false',
  ],
  ['export default Module;', ''],
  ['import.meta.url', '(globalThis.document?.baseURI||"file:///")'],
  ['import("node:module")', 'Promise.reject()'],
]) {
  if (!code.includes(from)) throw new Error(`manifold-3d ${version} is built differently, not found: ${from}`);
  code = code.replaceAll(from, to);
}
const wasm = fs.readFileSync(path.join(source, 'manifold.wasm')).toString('base64');
fs.writeFileSync(
  path.join(__dirname, '../vendor/manifold.js'),
  `// manifold-3d ${version} (${license}, https://github.com/elalish/manifold), packed as a classic script with embedded WASM.
(()=>{
${code}
const b64="${wasm}";
globalThis.loadManifold=async()=>{const w=await Module({wasmBinary:Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),locateFile:f=>f});w.setup();return w};
})();
`,
);
fs.copyFileSync(path.join(source, 'LICENSE'), path.join(__dirname, '../vendor/manifold-LICENSE.txt'));
console.log(`vendor/manifold.js now holds manifold-3d ${version}. Update the version in README.md and run the tests.`);
