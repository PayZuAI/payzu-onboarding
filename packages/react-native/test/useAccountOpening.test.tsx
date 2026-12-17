import { act, renderHook } from '@testing-library/react-native';
import { useAccountOpening } from '../src/useAccountOpening';

const SESSION = { url: 'https://abertura.example/embed/tok?h=app&s=assinatura', proposalId: 'prop_1' };

describe('useAccountOpening', () => {
  it('present() busca a sessão e abre; os eventos movem o status', async () => {
    const fetchSession = jest.fn(async () => SESSION);
    const { result } = await renderHook(() => useAccountOpening({ fetchSession }));
    expect(result.current.status).toBe('idle');
    await act(() => result.current.present());
    expect(result.current.status).toBe('open');
    expect(result.current.viewProps?.url).toBe(SESSION.url);
    await act(() => result.current.viewProps?.onEvent({ type: 'submitted', proposalId: 'prop_1' }));
    expect(result.current.status).toBe('submitted');
    expect(result.current.lastEvent).toEqual({ type: 'submitted', proposalId: 'prop_1' });
  });

  it('página que não carregou fica registrada em loadError e o status segue open (a view oferece o retry)', async () => {
    const { result } = await renderHook(() => useAccountOpening({ fetchSession: async () => SESSION }));
    await act(() => result.current.present());
    await act(() => result.current.viewProps?.onLoadError({ kind: 'timeout' }));
    expect(result.current.loadError).toEqual({ kind: 'timeout' });
    expect(result.current.status).toBe('open');
  });

  it('retry() busca outra sessão e limpa os erros; reset() volta a idle sem sessão nem evento', async () => {
    const fetchSession = jest.fn(async () => SESSION);
    const { result } = await renderHook(() => useAccountOpening({ fetchSession }));
    await act(() => result.current.present());
    await act(() => result.current.viewProps?.onEvent({ type: 'closed', reason: 'expired', proposalId: 'prop_1' }));
    await act(() => result.current.viewProps?.onLoadError({ kind: 'timeout' }));
    expect(result.current.status).toBe('closed');
    await act(() => result.current.retry());
    expect(fetchSession).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('open');
    expect(result.current.lastEvent).toBeNull();
    expect(result.current.loadError).toBeNull();
    await act(() => result.current.reset());
    expect(result.current.status).toBe('idle');
    expect(result.current.session).toBeNull();
    expect(result.current.lastEvent).toBeNull();
    expect(result.current.viewProps).toBeNull();
  });

  it('falha ao buscar a sessão vira status error com a causa', async () => {
    const cause = new Error('backend fora');
    const { result } = await renderHook(() => useAccountOpening({ fetchSession: async () => Promise.reject(cause) }));
    await act(() => result.current.present());
    expect(result.current.status).toBe('error');
    expect(result.current.error).toBe(cause);
  });

  it('falha na abertura seguinte limpa a sessão anterior', async () => {
    const sessions = [SESSION, { url: 'https://abertura.example/embed/tok?o=x&s=1' }];
    const { result } = await renderHook(() =>
      useAccountOpening({ fetchSession: async () => sessions.shift() ?? SESSION }),
    );
    await act(() => result.current.present());
    expect(result.current.viewProps?.url).toBe(SESSION.url);
    await act(() => result.current.present());
    expect(result.current.status).toBe('error');
    expect(result.current.session).toBeNull();
    expect(result.current.viewProps).toBeNull();
  });

  it('sessão com embedUrl que não é de app vira status error, sem chegar à view', async () => {
    const { result } = await renderHook(() =>
      useAccountOpening({ fetchSession: async () => ({ url: 'https://abertura.example/embed/tok?o=x&s=1' }) }),
    );
    await act(() => result.current.present());
    expect(result.current.status).toBe('error');
    expect(result.current.viewProps).toBeNull();
    expect(result.current.error).toBeInstanceOf(Error);
    expect((result.current.error as Error).message).toMatch(/embed\.host = "app"/);
  });
});
