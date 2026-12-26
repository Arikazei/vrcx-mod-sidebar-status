// Kein Bundler noetig: ES-Module plus Patch-Definition nach dist/ kopieren.
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
copyFileSync('src/index.js', 'dist/bundle.js');
copyFileSync('src/rows.js', 'dist/rows.js');
copyFileSync('src/perf.js', 'dist/perf.js');
copyFileSync('patches.json', 'dist/patches.json');
console.log('dist/ gebaut');
