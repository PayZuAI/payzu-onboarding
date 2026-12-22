// One version for every package of the account opening SDKs. `VERSION` is the source; this script writes it into
// each manifest (`node scripts/set-version.mjs 0.2.0`) or checks that they all agree and that the CHANGELOG has the
// version's section (`--check`, run by the CI).
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const VERSION_FILE = join(root, 'VERSION');
const CHANGELOG_FILE = join(root, 'CHANGELOG.md');
// Files that carry the version as text (no manifest, or the install line of a guide): the capture group in the middle
// is the version. Each one lists where it lives here and where it lives in the distribution repository (the Swift
// package goes to its root); one of them must exist, or the check fails instead of skipping a package.
const VERSIONED_TEXTS = [
  {
    paths: [
      'ios/Sources/PayZuOnboarding/PayZuOnboardingVersion.swift',
      'Sources/PayZuOnboarding/PayZuOnboardingVersion.swift',
    ],
    pattern: /(public static let current = ")([^"]+)(")/,
  },
  {
    paths: ['android/onboarding/src/main/java/br/com/payzu/onboarding/PayZuOnboardingVersion.kt'],
    pattern: /(public const val CURRENT: String = ")([^"]+)(")/,
  },
  { paths: ['android/gradle.properties'], pattern: /(^VERSION_NAME=)(.+)()$/m },
  { paths: ['packages/python/pyproject.toml'], pattern: /(^version = ")([^"]+)(")/m },
  { paths: ['packages/python/payzu_onboarding/_version.py'], pattern: /(^__version__ = ")([^"]+)(")/m },
  { paths: ['packages/go/version.go'], pattern: /(const Version = ")([^"]+)(")/ },
  {
    paths: ['packages/java/src/main/java/br/com/payzu/onboarding/Version.java'],
    pattern: /(public static final String CURRENT = ")([^"]+)(")/,
  },
  {
    paths: ['packages/java/pom.xml'],
    pattern: /(<artifactId>payzu-onboarding<\/artifactId>\s*<version>)([^<]+)(<\/version>)/,
  },
  { paths: ['packages/php/src/Version.php'], pattern: /(public const CURRENT = ')([^']+)(')/ },
  { paths: ['packages/ruby/lib/payzu/onboarding/version.rb'], pattern: /(VERSION = ')([^']+)(')/ },
  { paths: ['packages/ruby/README.md'], pattern: /(payzu-onboarding\.git', tag: ')([^']+)(')/ },
  { paths: ['packages/php/README.md'], pattern: /(composer require payzu\/onboarding:)(\S+)()$/m },
  { paths: ['ios/README.md'], pattern: /(payzu-onboarding\.git", exact: ")([^"]+)(")/ },
  { paths: ['ios/README.md'], pattern: /(versão exata `)([^`]+)(`)/ },
  { paths: ['android/README.md'], pattern: /(br\.com\.payzu:onboarding(?:-compose)?:)([^"]+)(")/g },
  { paths: ['examples/expo/package.json'], pattern: /("@payzu\/onboarding-react-native": "\^)([^"]+)(")/ },
  { paths: ['packages/python/README.md'], pattern: /(payzu-onboarding\.git@)([^#]+)(#subdirectory)/ },
  { paths: ['packages/go/README.md'], pattern: /(payzu-onboarding\/packages\/go@v)(\S+)()$/m },
  { paths: ['packages/java/README.md'], pattern: /(br\.com\.payzu:payzu-onboarding:)([^"]+)(")/ },
  ...['packages/java/README.md', 'android/README.md'].map((path) => ({
    paths: [path],
    pattern: /(raw\.githubusercontent\.com\/PayZuAI\/payzu-onboarding\/)([^/]+)(\/maven\/)/g,
  })),
  {
    paths: ['packages/java/README.md'],
    pattern: /(<artifactId>payzu-onboarding<\/artifactId>\s*<version>)([^<]+)(<\/version>)/,
  },
];
const SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

const packageManifests = () =>
  readdirSync(join(root, 'packages'))
    .map((name) => join(root, 'packages', name, 'package.json'))
    .filter((path) => {
      try {
        return !JSON.parse(readFileSync(path, 'utf8')).private;
      } catch {
        return false;
      }
    });

const readVersion = () => readFileSync(VERSION_FILE, 'utf8').trim();

const changelogHas = (version) => readFileSync(CHANGELOG_FILE, 'utf8').includes(`\n## ${version}\n`);

const findTextPath = ({ paths }) => paths.find((path) => existsSync(join(root, path))) ?? null;

const findTextVersion = (path, pattern) => {
  const entries = [
    ...readFileSync(join(root, path), 'utf8').matchAll(new RegExp(pattern.source, pattern.multiline ? 'gm' : 'g')),
  ];
  const versions = new Set(entries.map((entry) => entry[2]));
  return versions.size === 1 ? entries[0][2] : null;
};

const writeText = (path, pattern, version) => {
  const file = join(root, path);
  writeFileSync(file, readFileSync(file, 'utf8').replace(pattern, `$1${version}$3`));
};

const writeManifest = (path, version) => {
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  manifest.version = version;
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
};

const check = () => {
  const version = readVersion();
  const problems = [];
  if (!SEMVER.test(version)) problems.push(`VERSION fora do semver: ${version}`);
  for (const path of packageManifests()) {
    const manifest = JSON.parse(readFileSync(path, 'utf8'));
    if (manifest.version !== version)
      problems.push(`${manifest.name} está em ${manifest.version}, VERSION diz ${version}`);
  }
  for (const text of VERSIONED_TEXTS) {
    const path = findTextPath(text);
    const found = path === null ? null : findTextVersion(path, text.pattern);
    if (path === null) problems.push(`${text.paths.join(' ou ')} não encontrado`);
    else if (found !== version) problems.push(`${path} está em ${found ?? 'nada'}, VERSION diz ${version}`);
  }
  if (!changelogHas(version)) problems.push(`CHANGELOG.md sem a seção "## ${version}"`);
  if (problems.length > 0) {
    console.error('version_mismatch');
    for (const problem of problems) console.error(`  ${problem}`);
    process.exit(1);
  }
  console.log(`version_ok ${version}`);
};

const set = (version) => {
  if (!SEMVER.test(version)) {
    console.error(`versão fora do semver: ${version}`);
    process.exit(1);
  }
  if (!changelogHas(version)) {
    console.error(`changelog_missing ${version}: escreva a seção "## ${version}" em CHANGELOG.md antes`);
    process.exit(1);
  }
  // Every text is found and its pattern matches before the first write: a failure never leaves half the packages on
  // the new version.
  const texts = VERSIONED_TEXTS.map((text) => ({ ...text, path: findTextPath(text) }));
  const unusable = texts.filter(({ path, pattern }) => path === null || findTextVersion(path, pattern) === null);
  if (unusable.length > 0) {
    for (const { paths } of unusable) console.error(`version_file_unusable ${paths.join(' ou ')}`);
    process.exit(1);
  }
  writeFileSync(VERSION_FILE, `${version}\n`);
  for (const path of packageManifests()) writeManifest(path, version);
  for (const { path, pattern } of texts) writeText(path, pattern, version);
  console.log(`version_set ${version}: rode yarn generate:clients (o código gerado leva a versão)`);
};

const argument = process.argv[2];
if (argument === '--check') check();
else if (argument) set(argument);
else {
  console.error('uso: node scripts/set-version.mjs <X.Y.Z> | --check');
  process.exit(1);
}
