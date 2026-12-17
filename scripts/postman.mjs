// Writes the Postman collection of the integrator API from the contract (`openapi.json`): one folder per tag, every
// route with its example (or the smallest body the schema accepts), the token exchange that stores the access token
// and the collection's Bearer auth. Deterministic, so the CI can check that the committed file is current.
//
//   node scripts/postman.mjs           # writes postman/payzu-onboarding.postman_collection.json
//   node scripts/postman.mjs --check   # fails when the committed collection is not what the contract gives
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { parseArgs } from 'node:util';

const root = join(import.meta.dirname, '..');
// In the distribution repository the contract sits beside the packages; here it is the service's integrator cut.
const CONTRACTS = [join(root, 'openapi.json'), join(root, '..', 'docs', 'api', 'openapi.sdk.json')];
const OUTPUT = join(root, 'postman', 'payzu-onboarding.postman_collection.json');
const SCHEMA_URL = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json';
const TOKEN_PATH = '/oauth/token';
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
// How deep a sample body follows nested schemas; the contract has no recursion, so this only guards against one.
const MAX_DEPTH = 8;
// The collection variable behind each path parameter: `:id` is the proposal every route shares. A parameter missing
// here becomes a variable with its own name.
const PATH_VARIABLES = {
  id: { key: 'proposalId', description: 'Proposta usada nas rotas com `:id` (`id` de "Criar proposta").' },
};

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const optionsOf = () => {
  try {
    return parseArgs({ options: { check: { type: 'boolean' } } }).values;
  } catch (error) {
    fail(`${error.message}\nuso: node scripts/postman.mjs [--check]`);
    return {};
  }
};

const options = optionsOf();
const contractPath = CONTRACTS.find((candidate) => existsSync(candidate));
if (!contractPath) fail('contrato openapi.json não encontrado');
const contract = JSON.parse(readFileSync(contractPath, 'utf8'));

const resolve = (node) => {
  if (!node?.$ref) return node;
  const [, , section, name] = node.$ref.split('/');
  return resolve(contract.components[section][name]);
};

const scalarSampleOf = (schema) => {
  if (schema.type === 'integer' || schema.type === 'number') return schema.minimum ?? 0;
  if (schema.type === 'boolean') return false;
  if (schema.format === 'date-time') return '2026-01-01T00:00:00.000Z';
  if (schema.format === 'date') return '2026-01-01';
  return '';
};

/**
 * A body for a route the contract gives no example of: the schema's own example first, then the first enum value,
 * and of an object only the required fields, so the request shows what has to be sent and nothing else.
 */
const sampleOf = (node, depth = 0) => {
  const schema = resolve(node) ?? {};
  if (schema.example !== undefined) return schema.example;
  if (schema.enum) return schema.enum[0];
  const deeper = depth < MAX_DEPTH;
  const variant = schema.oneOf?.[0] ?? schema.anyOf?.[0] ?? schema.allOf?.[0];
  if (variant && deeper) return sampleOf(variant, depth + 1);
  if (schema.type === 'object' || schema.properties) return requiredFieldsOf(schema, depth);
  if (schema.type === 'array') return deeper ? [sampleOf(schema.items, depth + 1)] : [];
  return scalarSampleOf(schema);
};

const requiredFieldsOf = (schema, depth) => {
  const required = new Set(schema.required ?? []);
  return Object.fromEntries(
    Object.entries(schema.properties ?? {})
      .filter(([name]) => required.has(name))
      .map(([name, property]) => [name, depth < MAX_DEPTH ? sampleOf(property, depth + 1) : null]),
  );
};

const exampleOf = (content) => content?.example ?? Object.values(content?.examples ?? {})[0]?.value;

const json = (value) => JSON.stringify(value, null, 2);

const pathVariableOf = (parameter) =>
  PATH_VARIABLES[parameter.name] ?? { key: parameter.name, description: parameter.description ?? '' };

const urlOf = (path, parameters, lookup) => {
  const segments = path
    .split('/')
    .filter(Boolean)
    .map((segment) => segment.replace(/^\{(.+)\}$/, ':$1'));
  const pathParameters = parameters.filter((parameter) => parameter.in === 'path');
  const query = parameters.filter((parameter) => parameter.in === 'query' && !(lookup && parameter.name === 'taxId'));
  const valueOf = (parameter) => {
    const value = parameter.example ?? sampleOf(parameter.schema);
    return Array.isArray(value) ? value.join(',') : String(value ?? '');
  };
  return {
    raw: `{{baseUrl}}/${segments.join('/')}${lookup ? '?id={{proposalId}}' : ''}`,
    host: ['{{baseUrl}}'],
    path: segments,
    ...(query.length > 0 && {
      query: query.map((parameter) => ({
        key: parameter.name,
        value: lookup && parameter.name === 'id' ? '{{proposalId}}' : valueOf(parameter),
        description: parameter.description ?? '',
        disabled: !parameter.required && !(lookup && parameter.name === 'id'),
      })),
    }),
    ...(pathParameters.length > 0 && {
      variable: pathParameters.map((parameter) => ({
        key: parameter.name,
        value: `{{${pathVariableOf(parameter).key}}}`,
        description: parameter.description ?? pathVariableOf(parameter).description,
      })),
    }),
  };
};

const headerList = (hasBody) => [
  { key: 'Accept', value: 'application/json' },
  ...(hasBody ? [{ key: 'Content-Type', value: 'application/json' }] : []),
];

const TOKEN_TEST = [
  'const body = pm.response.json();',
  'if (body.access_token) pm.collectionVariables.set("token", body.access_token);',
];

const itemOf = (path, method, operation) => {
  const parameters = (operation.parameters ?? []).map(resolve);
  const lookup = operation.operationId === 'getProposal';
  const description = lookup
    ? 'Preencha proposalId ou desative id e informe clientCode. Para pesquisar por CPF ou CNPJ, use POST /v1/proposals/lookup com taxId no corpo.'
    : operation.description;
  const body = operation.requestBody && resolve(operation.requestBody).content?.['application/json'];
  const isToken = path === TOKEN_PATH;
  const requestBody = isToken
    ? {
        grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
        subject_token_type: 'urn:ietf:params:oauth:token-type:id_token',
        subject_token: '{{idToken}}',
        audience: '{{audience}}',
      }
    : body && (exampleOf(body) ?? sampleOf(body.schema));
  const request = {
    method: method.toUpperCase(),
    header: headerList(requestBody !== undefined),
    url: urlOf(path, parameters, lookup),
    description: [description, `\`${operation.operationId}\``].filter(Boolean).join('\n\n'),
    ...(isToken || (operation.security && operation.security.length === 0) ? { auth: { type: 'noauth' } } : {}),
    ...(requestBody !== undefined && {
      body: { mode: 'raw', raw: json(requestBody), options: { raw: { language: 'json' } } },
    }),
  };
  const responses = Object.entries(operation.responses ?? {})
    .filter(([status]) => status.startsWith('2'))
    .flatMap(([status, response]) => {
      const example = exampleOf(resolve(response).content?.['application/json']);
      return example === undefined
        ? []
        : [
            {
              name: `${status} ${resolve(response).description ?? ''}`.trim(),
              originalRequest: { method: request.method, header: request.header, url: request.url },
              status: resolve(response).description ?? '',
              code: Number(status),
              header: [{ key: 'Content-Type', value: 'application/json' }],
              body: json(example),
              _postman_previewlanguage: 'json',
            },
          ];
    });
  return {
    name: operation.summary ?? operation.operationId,
    ...(isToken && { event: [{ listen: 'test', script: { type: 'text/javascript', exec: TOKEN_TEST } }] }),
    request,
    response: responses,
  };
};

const folders = new Map(
  (contract.tags ?? []).map((tag) => [
    tag.name,
    { name: tag['x-displayName'] ?? tag.name, description: tag.description ?? '', item: [] },
  ]),
);
for (const [path, operations] of Object.entries(contract.paths)) {
  for (const method of METHODS) {
    const operation = operations[method];
    if (!operation) continue;
    const tag = operation.tags?.[0] ?? 'Outros';
    if (!folders.has(tag)) folders.set(tag, { name: tag, description: '', item: [] });
    folders.get(tag).item.push(itemOf(path, method, operation));
  }
}

const pathVariables = new Map(
  Object.values(contract.paths)
    .flatMap((operations) => METHODS.flatMap((method) => operations[method]?.parameters ?? []))
    .map(resolve)
    .filter((parameter) => parameter.in === 'path')
    .map((parameter) => [pathVariableOf(parameter).key, pathVariableOf(parameter)]),
);

const [production, sandbox] = contract.servers ?? [];
const collection = {
  info: {
    name: contract.info.title,
    description: contract.info.description ?? '',
    schema: SCHEMA_URL,
  },
  auth: { type: 'bearer', bearer: [{ key: 'token', value: '{{token}}', type: 'string' }] },
  variable: [
    {
      key: 'baseUrl',
      value: production?.url ?? '',
      type: 'string',
      description: sandbox ? `${production.description}; sandbox: ${sandbox.url}` : (production?.description ?? ''),
    },
    { key: 'audience', value: '', type: 'string', description: 'O tenant em nome de quem a conta de serviço age.' },
    {
      key: 'idToken',
      value: '',
      type: 'string',
      description: 'ID token Google da conta de serviço com grant no tenant; a troca de token o transforma em `token`.',
    },
    { key: 'token', value: '', type: 'string', description: 'Token da API, gravado pela troca de token.' },
    ...[...pathVariables.values()].map(({ key, description }) => ({ key, value: '', type: 'string', description })),
  ],
  item: [...folders.values()].filter((folder) => folder.item.length > 0),
};

const text = `${json(collection)}\n`;
if (options.check) {
  if (!existsSync(OUTPUT) || readFileSync(OUTPUT, 'utf8') !== text)
    fail(`postman_stale: rode node scripts/postman.mjs e commite ${relative(root, OUTPUT)}`);
  console.log('postman_up_to_date');
} else {
  mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, text);
  const requests = collection.item.reduce((total, folder) => total + folder.item.length, 0);
  console.log(`postman_written ${relative(root, OUTPUT)}: ${collection.item.length} pastas, ${requests} rotas`);
}
