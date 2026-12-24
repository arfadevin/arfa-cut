import { cpSync, mkdirSync, rmSync, readdirSync } from 'node:fs';

const skip = new Set(['.git', '.github', 'node_modules', 'dist', 'out', '.next', 'build.mjs', 'package.json', 'package-lock.json', 'README.md', '.gitignore', '.nvmrc']);
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
for (const name of readdirSync('.')) {
  if (skip.has(name)) continue;
  cpSync(name, `dist/${name}`, { recursive: true });
}
console.log('Static site copied to dist/');
