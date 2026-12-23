import { act, renderHook } from '@testing-library/react-native';
import { PermissionsAndroid, Platform } from 'react-native';
import type { FaceVerificationSession } from '../src/useFaceVerification';
import { useFaceVerification } from '../src/useFaceVerification';
import { fakeAppState } from './support/app-state';

const SESSION = { url: 'https://conta.loja.exemplo/embed/tok_1?h=app&s=assinatura', verificationId: 'face_1' };

let app: ReturnType<typeof fakeAppState>;
let fetchApi: jest.Mock;
beforeEach(() => {
  app = fakeAppState();
  fetchApi = jest.fn(async () => ({ ok: true }));
  globalThis.fetch = fetchApi as unknown as typeof fetch;
});
afterEach(() => jest.restoreAllMocks());

describe('useFaceVerification', () => {
  it('present() abre; o encerramento tira a view e guarda o motivo', async () => {
    const onEvent = jest.fn();
    const { result } = await renderHook(() => useFaceVerification({ fetchSession: async () => SESSION, onEvent }));
    await act(() => result.current.present());
    expect(result.current.status).toBe('open');
    expect(result.current.viewProps).toMatchObject(SESSION);
    const closed = { type: 'closed', reason: 'completed', verificationId: 'face_1' } as const;
    await act(() => result.current.viewProps?.onEvent(closed));
    expect(result.current.status).toBe('closed');
    expect(result.current.viewProps).toBeNull();
    expect(result.current.lastEvent).toEqual(closed);
    expect(onEvent).toHaveBeenCalledWith(closed);
  });

  it('o retorno ao app tira a view e entrega a dica', async () => {
    const onReturn = jest.fn();
    const { result } = await renderHook(() => useFaceVerification({ fetchSession: async () => SESSION, onReturn }));
    await act(() => result.current.present());
    await act(() => result.current.viewProps?.onReturn({ proposalId: null, status: 'COMPLETED' }));
    expect(result.current.status).toBe('returned');
    expect(result.current.viewProps).toBeNull();
    expect(onReturn).toHaveBeenCalledWith({ proposalId: null, status: 'COMPLETED' });
  });

  it('segundo plano antes de a sessão chegar encerra na hora e cancela a tentativa quando ela chega', async () => {
    let deliver: (session: FaceVerificationSession) => void = () => undefined;
    const fetchSession = () => new Promise<FaceVerificationSession>((resolve) => (deliver = resolve));
    const { result } = await renderHook(() => useFaceVerification({ fetchSession }));
    let opening: Promise<void> = Promise.resolve();
    await act(() => {
      opening = result.current.present();
    });
    await act(() => app.move('background'));
    expect(result.current.status).toBe('closed');
    expect(result.current.lastEvent).toEqual({ type: 'closed', reason: 'canceled', verificationId: null });
    await act(async () => {
      deliver(SESSION);
      await opening;
    });
    expect(result.current.viewProps).toBeNull();
    expect(fetchApi).toHaveBeenCalledTimes(1);
    expect(fetchApi.mock.calls[0][0]).toBe(
      'https://conta.loja.exemplo/api/journey/face-authentications/tok_1/actions/cancel',
    );
  });

  it('no Android, a pausa anterior ao present() não encerra a tentativa que ele abre', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    let answer: (granted: boolean) => void = () => undefined;
    jest.spyOn(PermissionsAndroid, 'check').mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { result } = await renderHook(() =>
      useFaceVerification({ fetchSession: () => new Promise<FaceVerificationSession>(() => undefined) }),
    );
    await act(() => app.move('background'));
    await act(() => void result.current.present());
    await act(async () => answer(true));
    expect(result.current.status).toBe('loading');
  });

  it('link que não é de app vira erro antes de abrir', async () => {
    const url = 'https://conta.loja.exemplo/embed/tok_1?o=https%3A%2F%2Floja.exemplo&s=x';
    const { result } = await renderHook(() => useFaceVerification({ fetchSession: async () => ({ url }) }));
    await act(() => result.current.present());
    expect(result.current.status).toBe('error');
    expect(result.current.viewProps).toBeNull();
  });
});
