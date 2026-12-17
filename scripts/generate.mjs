// Generates the Node SDK's types from the API contract: `docs/api/openapi.sdk.yaml`, the integrator's cut that
// `yarn docs:api` writes in `apps/api`. Nothing here edits it.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
// In the distribution repository the contract sits beside the packages; here it is the service's integrator cut.
const CANDIDATES = [join(root, 'openapi.yaml'), join(root, '..', 'docs', 'api', 'openapi.sdk.yaml')];
const spec = process.argv[2] ?? CANDIDATES.find((candidate) => existsSync(candidate)) ?? CANDIDATES[1];
if (!existsSync(spec)) {
  console.error(`contrato não encontrado: ${spec}`);
  process.exit(1);
}
const output = join(root, 'packages', 'node', 'src', 'generated', 'api.d.ts');
mkdirSync(join(root, 'packages', 'node', 'src', 'generated'), { recursive: true });
execFileSync(
  'yarn',
  ['workspace', '@payzu/onboarding', 'exec', 'openapi-typescript', spec, '-o', output, '--alphabetize'],
  {
    cwd: root,
    stdio: 'inherit',
  },
);
console.log(`tipos gerados em ${output}`);
