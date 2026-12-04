import { mkdir, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
const source = 'node_modules/@mlightcad/libredwg-web/wasm';
const target = 'public/wasm';
await mkdir(target, { recursive: true });
for (const name of ['libredwg-web.js', 'libredwg-web.wasm']) {
  const from = `${source}/${name}`;
  if (!existsSync(from)) throw new Error(`LibreDWG runtime asset not found: ${from}`);
  await copyFile(from, `${target}/${name}`);
}
console.log('LibreDWG WebAssembly runtime copied.');