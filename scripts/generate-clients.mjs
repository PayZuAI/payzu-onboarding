// Generates the typed layer of the backend SDKs from the contract (`openapi.json`): for each language only its
// `generated` folder is replaced; the client written by hand around it stays. The generator is a JVM tool (Java 11+ on
// the PATH) fetched once from Maven Central and checked by its hash on every run; nothing of it comes from npm. The Go
// package also needs Go on the PATH, for gofmt.
//
//   node scripts/generate-clients.mjs            # every language
//   node scripts/generate-clients.mjs --only python
//   node scripts/generate-clients.mjs --check    # fails when the committed code is not what the contract generates
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { parseArgs } from 'node:util';

const root = join(import.meta.dirname, '..');
const OPENAPI_DIR = join(root, 'openapi');
// In the distribution repository the contract sits beside the packages; here it is the service's integrator cut.
const CONTRACTS = [join(root, 'openapi.json'), join(root, '..', 'docs', 'api', 'openapi.sdk.json')];
const VERSION = readFileSync(join(root, 'VERSION'), 'utf8').trim();
const GENERATOR_VERSION = '7.22.0';
const GENERATOR_SHA256 = '3f1e6ce5c6ad4f15242c6170ab43aad4bad771622617eeece4a7d4f72ffaf329';
const GENERATOR_URL = `https://repo1.maven.org/maven2/org/openapitools/openapi-generator-cli/${GENERATOR_VERSION}/openapi-generator-cli-${GENERATOR_VERSION}.jar`;
const GENERATOR_JAR = join(
  process.env.XDG_CACHE_HOME || join(homedir(), '.cache'),
  'payzu-onboarding',
  `openapi-generator-cli-${GENERATOR_VERSION}.jar`,
);

// The templates import what some files need in every file: `re` and `field_validator` for the pattern and enum
// validators of a model, `warnings` for deprecated operations. A file that never uses one keeps no import of it.
const PYTHON_UNUSED_IMPORTS = [
  { unused: 'import re  # noqa: F401\n', replacement: '', use: 're.match(' },
  { unused: ', field_validator\n', replacement: '\n', use: '@field_validator' },
  { unused: 'import warnings\n', replacement: '', use: 'warnings.' },
];

// The client template tests the header against "" with `equals`; the Optional is present, so its value is never null.
const JAVA_REWRITES = [
  {
    unused: '!"".equals(contentDisposition.get())',
    replacement: '!contentDisposition.get().isEmpty()',
    use: null,
  },
];

const tidyWith = (extension, rules) => (dir) => {
  for (const file of listFiles(dir).filter((path) => path.endsWith(extension))) {
    const path = join(dir, file);
    const source = readFileSync(path, 'utf8');
    const tidied = rules.reduce(
      (text, { unused, replacement, use }) =>
        text.includes(unused) && (use === null || !text.includes(use)) ? text.replace(unused, replacement) : text,
      source,
    );
    if (tidied !== source) writeFileSync(path, tidied);
  }
};

// Fails on template drift.
const rewrite = (path, ...edits) => {
  const source = readFileSync(path, 'utf8');
  const result = edits.reduce((text, [pattern, replacement]) => {
    const updated = text.replace(pattern, replacement);
    if (updated === text) fail(`unexpected_template ${path}`);
    return updated;
  }, source);
  writeFileSync(path, result);
};

// The template writes a date-time of the query with `%z` (`+0000`), which is not ISO 8601 with the rest of the value and
// the API refuses; `isoformat` writes the offset as `+00:00`.
const PYTHON_QUERY_DATE_TIME = /\.strftime\(\s*self\.api_client\.configuration\.datetime_format\s*\)/g;

const tidyPython = (dir) => {
  rewrite(join(dir, 'api', 'face_authentications_api.py'), [PYTHON_QUERY_DATE_TIME, '.isoformat()']);
  tidyWith('.py', PYTHON_UNUSED_IMPORTS)(dir);
};

// The pinned generator dumps HTTP bodies and headers in debug mode. Keep the host logger, but emit only the
// operation declared by the generator, HTTP status (when received) and elapsed time.
const tidyGo = (dir) => {
  for (const file of readdirSync(dir).filter((name) => name.startsWith('api_'))) {
    rewrite(
      join(dir, file),
      [
        /localBasePath, err := a\.client\.cfg\.ServerURLWithContext\(r\.ctx, ("[\w.]+")\)/g,
        'const operation = $1\n\tlocalBasePath, err := a.client.cfg.ServerURLWithContext(r.ctx, operation)',
      ],
      [/a\.client\.callAPI\(req\)/g, 'a.client.callAPI(req, operation)'],
    );
  }
  rewrite(
    join(dir, 'client.go'),
    ['\t"net/http/httputil"\n', ''],
    [
      /func \(c \*APIClient\) callAPI\(request \*http.Request\)[\s\S]*?\n\}/,
      `func (c *APIClient) callAPI(request *http.Request, operation string) (*http.Response, error) {
	if !c.cfg.Debug {
		return c.cfg.HTTPClient.Do(request)
	}
	start := time.Now()
	resp, err := c.cfg.HTTPClient.Do(request)
	status := "unknown"
	if resp != nil {
		status = strconv.Itoa(resp.StatusCode)
	}
	log.Printf("operation=%s status=%s durationMs=%d", operation, status, time.Since(start).Milliseconds())
	return resp, err
}`,
    ],
  );
};

const tidyRuby = (dir) => {
  const root = join(dir, 'payzu_onboarding_generated');
  const api = join(root, 'api');
  // call_api is public. Even a direct caller cannot use :operation to pass arbitrary text to the logger.
  const operations = [];
  for (const file of readdirSync(api).sort()) {
    const path = join(api, file);
    for (const [, name] of readFileSync(path, 'utf8').matchAll(/:operation => :"([\w.]+)"/g)) operations.push(name);
    rewrite(path, [/ {6}if @api_client\.config\.debugging\n {8}@api_client\.config\.logger\.debug .*\n {6}end\n/g, '']);
  }
  rewrite(
    join(root, 'api_client.rb'),
    [/ {8}if config\.debugging\n {10}config\.logger\.debug .*\n {8}end\n\n?/g, ''],
    [
      '    # Call an API with given options.',
      `    DEBUG_OPERATIONS = %i[
      ${operations.join('\n      ')}
    ].freeze

    # Call an API with given options.`,
    ],
    [
      '      stream = nil\n      begin',
      `      stream = nil
      started = Process.clock_gettime(Process::CLOCK_MONOTONIC, :millisecond) if config.debugging
      begin`,
    ],
    [
      "        fail ApiError.new('Connection failed')",
      `        fail ApiError.new('Connection failed')
      ensure
        if started
          elapsed = Process.clock_gettime(Process::CLOCK_MONOTONIC, :millisecond) - started
          operation = DEBUG_OPERATIONS.find { |name| name == opts[:operation] } || :unknown
          status = response&.status
          status = 'unknown' unless status.is_a?(Integer) && status.between?(100, 599)
          config.logger.debug "operation=#{operation} status=#{status} durationMs=#{elapsed}"
        end`,
    ],
  );
};

// Per language: its config, the folder the generator writes the package to (inside its output) and where that
// folder lives in this workspace. Only `to` is ever replaced.
const LANGUAGES = {
  python: {
    config: 'python.yaml',
    from: join('payzu_onboarding', 'generated'),
    to: join(root, 'packages', 'python', 'payzu_onboarding', 'generated'),
    properties: [`packageVersion=${VERSION}`, `httpUserAgent=payzu-onboarding-python/${VERSION}`],
    tidy: tidyPython,
  },
  // The Go generator writes the package at the root of its output, beside docs and scripts: only the Go files go, and
  // they go through gofmt (the generator does not format them).
  go: {
    config: 'go.yaml',
    from: '.',
    to: join(root, 'packages', 'go', 'generated'),
    properties: [`packageVersion=${VERSION}`, `httpUserAgent=payzu-onboarding-go/${VERSION}`],
    include: (path, directory) => !directory && !path.includes('/') && path.endsWith('.go'),
    format: ['gofmt', '-w', '.'],
    tidy: tidyGo,
  },
  java: {
    config: 'java.yaml',
    from: join('src', 'main', 'java', 'br', 'com', 'payzu', 'onboarding', 'generated'),
    to: join(root, 'packages', 'java', 'src', 'main', 'java', 'br', 'com', 'payzu', 'onboarding', 'generated'),
    properties: [`artifactVersion=${VERSION}`, `httpUserAgent=payzu-onboarding-java/${VERSION}`],
    tidy: tidyWith('.java', JAVA_REWRITES),
  },
  php: {
    config: 'php.yaml',
    from: 'lib',
    to: join(root, 'packages', 'php', 'generated'),
    properties: [`artifactVersion=${VERSION}`, `httpUserAgent=payzu-onboarding-php/${VERSION}`],
  },
  ruby: {
    config: 'ruby.yaml',
    tidy: tidyRuby,
    from: 'lib',
    to: join(root, 'packages', 'ruby', 'generated'),
    properties: [`gemVersion=${VERSION}`, `httpUserAgent=payzu-onboarding-ruby/${VERSION}`],
  },
};

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const optionsOf = () => {
  try {
    return parseArgs({ options: { only: { type: 'string' }, check: { type: 'boolean' } } }).values;
  } catch (error) {
    return fail(`${error.message}\nuso: node scripts/generate-clients.mjs [--only <linguagem>] [--check]`);
  }
};

const options = optionsOf();
const contract = CONTRACTS.find((candidate) => existsSync(candidate)) ?? fail('contrato openapi.json não encontrado');
// Every generated file repeats the contract's description in its header. The API's long introduction (status, errors,
// reasons) belongs to the docs, so the generator reads a copy whose description is one line.
const GENERATED_DESCRIPTION = 'Camada gerada do contrato da API de abertura de conta PayZu.';
const inputDir = mkdtempSync(join(tmpdir(), 'payzu-onboarding-contract-'));
process.on('exit', () => rmSync(inputDir, { recursive: true, force: true }));
const input = join(inputDir, 'openapi.json');
const spec = JSON.parse(readFileSync(contract, 'utf8'));
writeFileSync(input, JSON.stringify({ ...spec, info: { ...spec.info, description: GENERATED_DESCRIPTION } }));
if (options.only && !LANGUAGES[options.only])
  fail(`linguagem desconhecida: ${options.only} (conhecidas: ${Object.keys(LANGUAGES).join(', ')})`);
const selected = Object.entries(LANGUAGES).filter(([name]) => !options.only || name === options.only);

const sha256Of = (bytes) => createHash('sha256').update(bytes).digest('hex');

const DOWNLOAD_TIMEOUT_MS = 120_000;

// The cached jar is used only while its hash is the pinned one; a download that does not match is never written.
const ensureGenerator = async () => {
  if (existsSync(GENERATOR_JAR) && sha256Of(readFileSync(GENERATOR_JAR)) === GENERATOR_SHA256) return GENERATOR_JAR;
  const response = await fetch(GENERATOR_URL, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) }).catch((error) =>
    fail(`generator_download_failed ${error.message}`),
  );
  if (!response.ok) fail(`generator_download_failed ${response.status} ${GENERATOR_URL}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (sha256Of(bytes) !== GENERATOR_SHA256) fail(`generator_hash_mismatch ${GENERATOR_URL}`);
  mkdirSync(dirname(GENERATOR_JAR), { recursive: true });
  const partial = `${GENERATOR_JAR}.${process.pid}.partial`;
  writeFileSync(partial, bytes);
  renameSync(partial, GENERATOR_JAR);
  return GENERATOR_JAR;
};

// Bytecode the interpreter writes beside the package when its tests run is not part of what the contract generates.
const LOCAL_ONLY = new Set(['__pycache__']);

const listFiles = (dir, base = dir) =>
  readdirSync(dir)
    .filter((entry) => !LOCAL_ONLY.has(entry))
    .flatMap((entry) => {
      const path = join(dir, entry);
      return statSync(path).isDirectory() ? listFiles(path, base) : [relative(base, path)];
    });

const isSameTree = (left, right) => {
  if (!existsSync(left) || !existsSync(right)) return false;
  const files = listFiles(left).sort();
  const others = listFiles(right).sort();
  return (
    files.length === others.length &&
    files.every(
      (file, index) => file === others[index] && readFileSync(join(left, file)).equals(readFileSync(join(right, file))),
    )
  );
};

const isDirectory = (path) => statSync(path).isDirectory();

// Runs the generator for one language into a temporary folder, keeps what the language takes from it (formatted and
// tidied, when the language has a step for it) and hands that to `use`; the folders are gone when `use` returns.
const withGenerated = (name, language, use) => {
  const output = mkdtempSync(join(tmpdir(), `payzu-onboarding-${name}-`));
  const staged = mkdtempSync(join(tmpdir(), `payzu-onboarding-${name}-staged-`));
  try {
    execFileSync(
      'java',
      [
        '-jar',
        generator,
        'generate',
        '-c',
        join('config', language.config),
        '-i',
        input,
        '-o',
        output,
        '--additional-properties',
        language.properties.join(','),
      ],
      { cwd: OPENAPI_DIR, stdio: ['ignore', 'ignore', 'inherit'] },
    );
    const produced = join(output, language.from);
    cpSync(produced, staged, {
      recursive: true,
      filter: (source) =>
        source === produced || !language.include || language.include(relative(produced, source), isDirectory(source)),
    });
    if (language.format) {
      const [command, ...args] = language.format;
      execFileSync(command, args, { cwd: staged, stdio: ['ignore', 'ignore', 'inherit'] });
    }
    language.tidy?.(staged);
    return use(staged);
  } finally {
    rmSync(output, { recursive: true, force: true });
    rmSync(staged, { recursive: true, force: true });
  }
};

const generator = await ensureGenerator();
if (options.check) {
  const stale = selected
    .filter(([name, language]) => !withGenerated(name, language, (produced) => isSameTree(produced, language.to)))
    .map(([name]) => name);
  if (stale.length > 0) fail(`clients_stale ${stale.join(' ')}: rode node scripts/generate-clients.mjs e commite`);
  console.log('clients_up_to_date');
} else {
  for (const [name, language] of selected) {
    withGenerated(name, language, (produced) => {
      rmSync(language.to, { recursive: true, force: true });
      cpSync(produced, language.to, { recursive: true });
    });
  }
  console.log(`clients_generated a partir de ${relative(root, contract)}`);
}
