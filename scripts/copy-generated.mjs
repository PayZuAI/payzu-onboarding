// `tsc` never emits an input `.d.ts`: the generated contract types are copied next to each build so the published
// declarations resolve `./generated/api.js`.
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const pkg = process.cwd();
const source = join(pkg, 'src', 'generated', 'api.d.ts');
for (const build of ['esm', 'cjs']) {
  const target = join(pkg, 'dist', build, 'generated');
  mkdirSync(target, { recursive: true });
  copyFileSync(source, join(target, 'api.d.ts'));
}
