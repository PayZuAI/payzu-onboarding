// What a backend does with the account opening API, one command per step. Node 24 runs the file as it is
// (`node src/cli.ts`); nothing here is built. Configuration comes from the environment (see `.env.example`).
import { createServer } from 'node:http';
import {
  AccountOpening,
  AccountOpeningError,
  isKnownCallback,
  verifyCallback,
  type AuthOptions,
} from '@payzu/onboarding';

const DEFAULT_BASE_URL = 'https://api.sandbox.abrirconta.payzu.com.br';
const DEFAULT_ORIGIN = 'http://localhost:4300';
const DEFAULT_CONTACT = '5511999990000';
const DEFAULT_CALLBACK_PORT = 4310;
// A delivery is a few kilobytes; anything beyond this is not the API talking.
const MAX_CALLBACK_BODY_BYTES = 1024 * 1024;
// The sandbox's test company: its board needs no analyst, so the proposal is approved by itself.
const SANDBOX_COMPANY = '12345678000195';
const SANDBOX_PERSON = '52998224725';

const setting = (name: string, fallback = ''): string => process.env[name] ?? fallback;

const authOf = (): AuthOptions => {
  const idToken = setting('PAYZU_ID_TOKEN');
  return idToken ? { idToken } : { google: true };
};

const api = new AccountOpening({
  baseUrl: setting('PAYZU_BASE_URL', DEFAULT_BASE_URL),
  audience: setting('PAYZU_AUDIENCE'),
  auth: authOf(),
});

const origin = setting('ALLOWED_ORIGIN', DEFAULT_ORIGIN);

const show = (label: string, value: unknown): void => {
  console.log(`\n${label}`);
  console.log(JSON.stringify(value, null, 2));
};

type Delivery = 'link' | 'page' | 'app';

const deliveryOf = (argv: string[]): Delivery => {
  if (argv.includes('--app')) return 'app';
  return argv.includes('--embed') ? 'page' : 'link';
};

// The page's origin must be registered before a proposal may be embedded in it. The update replaces the whole
// section, so the current lists are read and written back with the origin added.
const ensureOrigin = async (): Promise<void> => {
  const current = await api.settings.embed();
  if (current.allowedOrigins.includes(origin)) return;
  await api.settings.updateEmbed({ ...current, allowedOrigins: [...current.allowedOrigins, origin] });
  console.log(`origem ${origin} cadastrada no tenant`);
};

// Where the embedded journey is drawn: the example page, or a WebView in the app (no registration needed).
const embedOf = async (delivery: Delivery) => {
  if (delivery === 'link') return undefined;
  if (delivery === 'app') return { host: 'app' as const };
  await ensureOrigin();
  return { origin };
};

const printLink = (label: string, links: { journeyUrl: string | null; embedUrl: string | null }): void => {
  if (links.embedUrl)
    console.log(`\nembedUrl ${label} (cole na página ou no app; nunca em log de produção):\n${links.embedUrl}`);
  if (links.journeyUrl)
    console.log(`\njourneyUrl ${label} (abra no navegador; nunca em log de produção):\n${links.journeyUrl}`);
};

const create = async (taxId: string, delivery: Delivery): Promise<void> => {
  const embed = await embedOf(delivery);
  const created = await api.proposals.create({
    clientCode: `exemplo:${taxId}:${Date.now()}`,
    type: 'COMPANY',
    taxId,
    contact: setting('CONTACT', DEFAULT_CONTACT),
    ...(embed ? { embed } : {}),
  });
  show('proposta criada', {
    id: created.id,
    status: created.status,
    delivery: created.delivery,
    expiresAt: created.expiresAt,
  });
  printLink('da proposta', created);
};

const status = async (id: string): Promise<void> => {
  const proposal = await api.proposals.get({ id });
  show('proposta', {
    id: proposal.id,
    status: proposal.status,
    delivery: proposal.delivery,
    version: proposal.version,
    decidedAt: proposal.decidedAt,
    expiresAt: proposal.expiresAt,
  });
};

// Without a flag the link keeps its mode and destination; with one, an embedded proposal moves to that destination.
const link = async (id: string, delivery: Delivery): Promise<void> => {
  const embed = await embedOf(delivery);
  const issued = await api.proposals.issueLink(id, embed ? { embed } : {});
  printLink('novo (o anterior deixou de abrir)', issued);
};

// Without a flag the capture opens by link, in the browser; the result comes by callback or by `facial-status`.
const face = async (taxId: string, delivery: Delivery): Promise<void> => {
  const embed = await embedOf(delivery);
  const created = await api.faceAuthentications.create({
    external_id: `exemplo:${Date.now()}`,
    tax_id: taxId,
    ...(embed ? { embed } : {}),
  });
  show('autenticação facial iniciada', { id: created.id, status: created.status, expires_at: created.expires_at });
  console.log(`\ncapture_url (nunca em log de produção):\n${created.capture_url}`);
};

const faceStatus = async (id: string): Promise<void> => {
  const current = await api.faceAuthentications.get(id);
  show('autenticação facial', {
    id: current.id,
    status: current.status,
    rejection_reason: current.rejection_reason,
    finished_at: current.finished_at,
  });
};

const domain = async (host?: string): Promise<void> => {
  const current = host ? await api.settings.updateDomain({ host }) : await api.settings.domain();
  show('domínio dos links', current);
};

const callbacks = (): void => {
  const secret = setting('PAYZU_CALLBACK_SECRET');
  if (!secret) throw new Error('PAYZU_CALLBACK_SECRET ausente');
  const port = Number(setting('CALLBACK_PORT', String(DEFAULT_CALLBACK_PORT)));
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    const read = { bytes: 0, rejected: false };
    request.on('data', (chunk: Buffer) => {
      if (read.rejected) return;
      read.bytes += chunk.length;
      if (read.bytes > MAX_CALLBACK_BODY_BYTES) {
        read.rejected = true;
        response.writeHead(413).end();
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (read.rejected) return;
      try {
        const envelope = verifyCallback({ headers: request.headers, body: Buffer.concat(chunks), secret });
        console.log(
          JSON.stringify({
            event: isKnownCallback(envelope) ? envelope.event : 'unknown',
            id: /^[a-zA-Z0-9_-]{1,128}$/.test(envelope.id) ? envelope.id : null,
            attempt: Number.isSafeInteger(envelope.attempt) && envelope.attempt > 0 ? envelope.attempt : null,
          }),
        );
        response.writeHead(204).end();
      } catch (error) {
        console.error('callback recusado:', error instanceof Error ? error.message : error);
        response.writeHead(400).end();
      }
    });
  });
  server.listen(port, () => {
    const address = server.address();
    const listeningPort = address && typeof address === 'object' ? address.port : port;
    console.log(
      `callbacks em http://localhost:${listeningPort}/ (exponha com https: URL de callback do tenant ou callbackUrl da proposta)`,
    );
  });
};

const USAGE = `uso:
  criar [cnpj] [--embed | --app]   cria uma proposta: por link, embutida na página (--embed) ou no app (--app)
  status <id>                      proposta
  link <id> [--embed | --app]      emite outro link; na embutida, o destino pode mudar
  facial [cpf] [--embed | --app]   inicia uma autenticação facial: por link, na página (--embed) ou no app (--app)
  facial-status <id>               autenticação facial
  dominio [host]                   domínio dos links; com host, pede a troca e mostra o CNAME a criar
  callbacks                        recebe e verifica callbacks`;

const run = async (argv: string[]): Promise<void> => {
  const [command, ...rest] = argv;
  const given = rest.find((value) => !value.startsWith('--'));
  const delivery = deliveryOf(argv);
  if (command === 'criar') return create(given ?? SANDBOX_COMPANY, delivery);
  if (command === 'status' && given) return status(given);
  if (command === 'link' && given) return link(given, delivery);
  if (command === 'facial') return face(given ?? SANDBOX_PERSON, delivery);
  if (command === 'facial-status' && given) return faceStatus(given);
  if (command === 'dominio') return domain(given);
  if (command === 'callbacks') return callbacks();
  console.log(USAGE);
  process.exitCode = 1;
  return undefined;
};

run(process.argv.slice(2)).catch((error: unknown) => {
  if (error instanceof AccountOpeningError) {
    console.error(
      `erro ${error.kind}${error.status ? ` ${error.status}` : ''}${error.code ? ` ${error.code}` : ''}: ${error.message}`,
    );
    if (error.problem) console.error(JSON.stringify(error.problem, null, 2));
  } else {
    console.error(error);
  }
  process.exitCode = 1;
});
