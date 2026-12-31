import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';
import { compileContent } from '@thw/content-schema/compiler';

/** Everything the image needs ends up in dist/, without node_modules. */
const root = import.meta.dirname;
const dist = path.join(root, 'dist');

await rm(dist, { recursive: true, force: true });
await mkdir(dist);

await build({
  absWorkingDir: root,
  entryPoints: ['src/main.ts', 'src/migrate.ts', 'src/healthcheck.ts'],
  outdir: dist,
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  sourcemap: true,
  // Optional native driver of pg, loaded only by code that asks for it.
  external: ['pg-native'],
  // Some dependencies are CommonJS and call require() for Node's own modules.
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
  logLevel: 'warning',
});

const catalog = await compileContent(path.join(root, '../../content'));
await writeFile(path.join(dist, 'catalog.json'), JSON.stringify(catalog));
await cp(path.join(root, 'migrations'), path.join(dist, 'migrations'), { recursive: true });
