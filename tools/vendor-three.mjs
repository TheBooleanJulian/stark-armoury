// Copies the few three.js files the site uses into js/vendor/three, keeping their relative paths,
// so index.html can load them with an import map and no build step. Run: npm run vendor-three
import { cpSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const src = 'node_modules/three', out = '../js/vendor/three';
const files = [
  'build/three.module.min.js',
  'examples/jsm/loaders/GLTFLoader.js',
  'examples/jsm/utils/BufferGeometryUtils.js',
  'examples/jsm/libs/meshopt_decoder.module.js',
  'examples/jsm/environments/RoomEnvironment.js',
  'LICENSE',
];
for (const f of files) { mkdirSync(dirname(join(out, f)), { recursive: true }); cpSync(join(src, f), join(out, f)); }
const v = JSON.parse(readFileSync(join(src, 'package.json'), 'utf8')).version;
writeFileSync(join(out, 'VERSION'), v + '\n');
console.log('three.js', v, '->', out);
