import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const estufaDir = path.join(root, 'componentes', 'jardim-dos-ciclos');
const distIndex = path.join(estufaDir, 'dist', 'index.html');
const srcDir = path.join(estufaDir, 'src');

function newestMtime(dir) {
  let latest = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) latest = Math.max(latest, newestMtime(full));
    else latest = Math.max(latest, fs.statSync(full).mtimeMs);
  }
  return latest;
}

const distMtime = fs.existsSync(distIndex) ? fs.statSync(distIndex).mtimeMs : 0;
const srcMtime = fs.existsSync(srcDir) ? newestMtime(srcDir) : 0;

if (distMtime >= srcMtime && distMtime > 0) {
  console.log('[prebuild] jardim-dos-ciclos/dist está atualizado.');
  process.exit(0);
}

const nodeModulesDir = path.join(estufaDir, 'node_modules');
if (!fs.existsSync(nodeModulesDir)) {
  console.log('[prebuild] Instalando dependências de jardim-dos-ciclos...');
  execSync('npm install --no-audit --no-fund', { cwd: estufaDir, stdio: 'inherit' });
}

console.log('[prebuild] Compilando jardim-dos-ciclos...');
execSync('npm run build', { cwd: estufaDir, stdio: 'inherit' });
