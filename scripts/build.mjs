/* Bundle único con esbuild: src/app.js → app.js (ESM, minificado), copia de estilos y
   despliegue tal cual a la raíz del repo (GitHub Pages sirve la rama main sin compilar). */
import { build } from 'esbuild';
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const git = (cmd, fallback) => {
  try {
    return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return fallback;
  }
};
const version = `${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}-${git('git rev-parse --short HEAD', 'dev')}`;

await build({
  entryPoints: ['src/app.js'],
  bundle: true,
  format: 'esm',
  target: 'es2020',
  minify: true,
  sourcemap: false,
  outfile: 'app.js',
  define: { __BUILD__: JSON.stringify(version) },
  logLevel: 'info',
});
fs.copyFileSync('src/style.css', 'styles.css');

// Sube ?v=N para saltar la caché de GitHub Pages (max-age=600) y evita que el usuario vea la versión vieja.
const html = fs.readFileSync('index.html', 'utf8');
const bump = (text, file) => {
  const m = text.match(new RegExp(`${file}\\?v=([0-9]+)`));
  const v = m ? Number(m[1]) + 1 : 1;
  return text.replace(new RegExp(`${file}\\?v=[0-9]+`), `${file}?v=${v}`);
};
fs.writeFileSync('index.html', bump(bump(html, 'styles.css'), 'app.js'));
fs.writeFileSync('.nojekyll', '');
console.log(`build ${version}`);
