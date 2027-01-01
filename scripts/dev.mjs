/* Servidor de desarrollo: esbuild en watch y http.server en el puerto 8080. */
import { context } from 'esbuild';
import { spawn } from 'node:child_process';
import fs from 'node:fs';

fs.copyFileSync('src/style.css', 'styles.css');
const ctx = await context({
  entryPoints: ['src/app.js'],
  bundle: true,
  format: 'esm',
  target: 'es2020',
  outfile: 'app.js',
  define: { __BUILD__: '"dev"' },
  logLevel: 'info',
});
await ctx.watch();
const server = spawn('python3', ['-m', 'http.server', process.env.PORT || '8080', '--bind', '0.0.0.0'], { stdio: 'inherit' });
process.on('SIGINT', () => {
  server.kill();
  process.exit(0);
});
