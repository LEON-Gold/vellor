// sets the app's version everywhere (tauri.conf.json, Cargo.toml, package.json): node tools/version.mjs 1.2.3 (or v1.2.3)
import { readFileSync, writeFileSync } from 'node:fs';
const v = (process.argv[2] || '').replace(/^v/, '');
if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(v)) { console.error('version?', process.argv[2]); process.exit(1); }
const at = p => new URL('../' + p, import.meta.url);
const edit = (p, f) => writeFileSync(at(p), f(readFileSync(at(p), 'utf8')));
edit('src-tauri/tauri.conf.json', s => s.replace(/"version": "[^"]*"/, `"version": "${v}"`));
edit('src-tauri/Cargo.toml', s => s.replace(/^version = "[^"]*"/m, `version = "${v}"`));
edit('package.json', s => s.replace(/"version": "[^"]*"/, `"version": "${v}"`));
console.log('version', v);
