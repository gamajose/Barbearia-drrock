import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(desktopDir, '..');
const stagingDir = path.join(desktopDir, 'staging');
const serverStageDir = path.join(desktopDir, 'staging-server');
const distDir = path.join(desktopDir, 'dist');
const serverDistDir = path.join(repoRoot, 'server', 'dist');
const pkg = JSON.parse(fs.readFileSync(path.join(desktopDir, 'package.json'), 'utf8'));
const serverPkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'server', 'package.json'), 'utf8'));

if (!fs.existsSync(distDir) || !fs.existsSync(serverDistDir)) {
  throw new Error('Execute npm run build antes de empacotar.');
}

// 1. Desktop Electron app staging (zero runtime deps)
fs.rmSync(stagingDir, { recursive: true, force: true });
fs.mkdirSync(stagingDir, { recursive: true });
fs.cpSync(distDir, path.join(stagingDir, 'dist'), { recursive: true });
fs.writeFileSync(
  path.join(stagingDir, 'package.json'),
  JSON.stringify(
    {
      name: 'barbearia-drrock-desktop',
      version: pkg.version,
      description: pkg.description,
      author: pkg.author,
      main: 'dist/main.js',
    },
    null,
    2
  )
);

// 2. Server production-only staging (copies dist + installs ONLY server production dependencies)
fs.rmSync(serverStageDir, { recursive: true, force: true });
fs.mkdirSync(serverStageDir, { recursive: true });
fs.cpSync(serverDistDir, path.join(serverStageDir, 'dist'), { recursive: true });
fs.writeFileSync(
  path.join(serverStageDir, 'package.json'),
  JSON.stringify(
    {
      name: serverPkg.name,
      version: serverPkg.version,
      type: 'module',
      dependencies: serverPkg.dependencies,
    },
    null,
    2
  )
);

console.log('Instalando apenas dependências de produção do servidor em staging-server...');
execSync('npm install --omit=dev --ignore-scripts --no-audit --no-fund --workspaces=false', {
  cwd: serverStageDir,
  stdio: 'inherit',
});

console.log('Staging desktop + server pronto!');
