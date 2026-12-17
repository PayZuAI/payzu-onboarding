import { openAuthSessionAsync } from 'expo-web-browser';
import { openAccountOpening } from '../src/expo';

jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const open = jest.mocked(openAuthSessionAsync);
const returnUrl = 'https://app.exemplo.com.br/volta';
const url = `https://abertura.exemplo.com.br/embed/abc?h=app&ret=${encodeURIComponent(returnUrl)}&s=x`;

describe('abertura pelo navegador do Expo', () => {
  beforeEach(() => open.mockReset());

  it('só abre o link de app que inclui o retorno informado', async () => {
    open.mockResolvedValue({ type: 'dismiss' });
    for (const invalid of [
      url.replace('h=app', 'o=https%3A%2F%2Fapp.exemplo.com.br'),
      url.replace('https:', 'http:'),
      url.replace('ret=', 'outro='),
      url.replace('volta', 'destino'),
      `${url}&ret=ignorado`,
    ]) {
      await expect(openAccountOpening({ url: invalid, returnUrl })).rejects.toThrow();
    }
    const scheme = 'exemplo://volta';
    const custom = url.replace(encodeURIComponent(returnUrl), encodeURIComponent(scheme));
    await expect(openAccountOpening({ url: custom, returnUrl: scheme })).rejects.toThrow(/HTTPS/);
    expect(open).not.toHaveBeenCalled();
  });

  it('valida o destino antes de ler os dados opcionais da volta', async () => {
    const options = { url, returnUrl };
    open.mockResolvedValueOnce({ type: 'success', url: `${returnUrl}?status=SUBMITTED` });
    await expect(openAccountOpening(options)).resolves.toEqual({
      type: 'returned',
      hint: { status: 'SUBMITTED', proposalId: null },
    });
    open.mockResolvedValueOnce({ type: 'success', url: `${returnUrl}r?status=APPROVED` });
    await expect(openAccountOpening(options)).resolves.toEqual({ type: 'dismissed' });
    open.mockResolvedValueOnce({ type: 'cancel' });
    await expect(openAccountOpening(options)).resolves.toEqual({ type: 'dismissed' });
  });

  it('distingue destinos de um esquema próprio mesmo quando URL da plataforma é incompleta', () => {
    const nativeURL = globalThis.URL;
    try {
      globalThis.URL = class {
        get pathname() {
          throw new Error('URL.pathname not implemented');
        }
      } as unknown as typeof URL;
      jest.isolateModules(() => {
        const { navigationPolicyOf } = jest.requireActual<typeof import('../src/navigation')>('../src/navigation');
        const link = 'https://abertura.exemplo.com.br/embed/abc?h=app&ret=exemplo%3A%2F%2Fvolta&s=x';
        const policy = navigationPolicyOf(link);
        expect(policy.verdict({ url: 'exemplo://volta?status=SUBMITTED' })).toBe('return');
        expect(policy.verdict({ url: 'exemplo://outra' })).toBe('external');
      });
    } finally {
      globalThis.URL = nativeURL;
    }
  });
});
