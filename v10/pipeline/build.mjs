// v10 build: src/main.js -> v10/index.html (JS inline; data/ and assets/ as separate files). Uses node_modules from the v9 workspace.
import { build } from '/workspace/unifeso-explorer/v9/node_modules/esbuild/lib/main.js';
import fs from 'node:fs';
const NM = '/workspace/unifeso-explorer/v9/node_modules/';
const res = await build({ entryPoints: ['/workspace/te-v10/src/main.js'], bundle: true, minify: true, format: 'iife', target: ['es2020'], write: false, legalComments: 'none', nodePaths: [NM],
  define: { 'import.meta.url': JSON.stringify('https://draco.invalid/') },
  plugins: [{ name: 'nm', setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: NM + 'three/build/three.module.js' }));
    b.onResolve({ filter: /^three\/(addons|examples\/jsm)\// }, (a) => ({ path: NM + 'three/examples/jsm/' + a.path.replace(/^three\/(addons|examples\/jsm)\//, '') }));
  } }] }).catch(e => { console.error(e.message); process.exit(1); });
const app = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const tpl = fs.readFileSync('/workspace/te-v10/src/template.html', 'utf8');
const html = tpl.replace('/*__APP__*/', () => '/* three.js r187 (MIT), 3d-tiles-renderer (Apache-2.0) */\n' + app);
const out = process.argv[2] || '/workspace/te-audit/repo/v10';
fs.mkdirSync(out, { recursive: true });
const tok = process.env[process.argv[3] || 'CESIUM_ION_TOKEN_PUBLIC'] || '';
fs.writeFileSync(out + '/index.html', tok ? html.split('__CESIUM_ION_TOKEN__').join(tok) : html);
for (const d of ['data', 'assets']) fs.cpSync('/workspace/te-v10/' + d, out + '/' + d, { recursive: true });
fs.copyFileSync('/workspace/te-v10/CREDITS.md', out + '/CREDITS.md');
console.log('html', (html.length / 1024).toFixed(0), 'KB ->', out, tok ? '(token injected)' : '(no token)');
