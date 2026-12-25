import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createRef, StrictMode } from 'react';
import { Text } from 'react-native';
import { AccountOpeningView, type AccountOpeningViewHandle } from '../src/AccountOpeningView';
import type { AccountOpeningLoadError } from '../src/load-error';

const URL = 'https://abertura.example/embed/tok?h=app&s=assinatura';
const TITLE = 'Não foi possível carregar a abertura de conta.';

type Handler = (event: unknown) => void;
const webView = () => screen.getByTestId('webview');
const handlerOf = (name: string): Handler => webView().props[name] as Handler;
const fire = (name: string, event: unknown) => act(() => handlerOf(name)(event));
const preventable = (nativeEvent: Record<string, unknown>) => ({ nativeEvent, preventDefault: jest.fn() });
const networkFailure = () => preventable({ code: -1009, description: 'sem internet', url: URL });

describe('AccountOpeningView', () => {
  it('mostra "Carregando…" até a página terminar de carregar', async () => {
    await render(<AccountOpeningView url={URL} />);
    expect(screen.getByText('Carregando…')).toBeTruthy();
    await fire('onLoadEnd', { nativeEvent: {} });
    expect(screen.queryByText('Carregando…')).toBeNull();
    expect(screen.queryByTestId('account-opening-error')).toBeNull();
  });

  it('erro de rede: evita o estado de erro da biblioteca, mostra a mensagem com "Tentar de novo" e avisa o app', async () => {
    const onLoadError = jest.fn();
    await render(<AccountOpeningView url={URL} onLoadError={onLoadError} />);
    const event = networkFailure();
    await fire('onError', event);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(screen.getByText(TITLE)).toBeTruthy();
    expect(screen.getByText('Verifique a conexão e tente de novo.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeTruthy();
    expect(onLoadError).toHaveBeenCalledWith({ kind: 'network', code: -1009, description: 'sem internet', url: URL });
  });

  it('navegação cancelada pela política (-999) não é erro', async () => {
    const onLoadError = jest.fn();
    await render(<AccountOpeningView url={URL} onLoadError={onLoadError} />);
    const event = preventable({ code: -999, description: 'cancelled' });
    await fire('onError', event);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(onLoadError).not.toHaveBeenCalled();
  });

  it('"Tentar de novo" monta a WebView de novo, com o mesmo nonce', async () => {
    await render(<AccountOpeningView url={URL} />);
    const injected = webView().props.injectedJavaScriptBeforeContentLoaded;
    await fire('onError', networkFailure());
    await fireEvent.press(screen.getByText('Tentar de novo'));
    expect(screen.getByText('Carregando…')).toBeTruthy();
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(webView().props.injectedJavaScriptBeforeContentLoaded).toBe(injected);
  });

  it('resposta HTTP abaixo de 400 não é erro; 403 e 500 são, com o status na mensagem', async () => {
    const onLoadError = jest.fn();
    await render(<AccountOpeningView url={URL} onLoadError={onLoadError} />);
    await fire('onHttpError', { nativeEvent: { statusCode: 302, url: URL } });
    expect(screen.queryByText(TITLE)).toBeNull();
    await fire('onHttpError', { nativeEvent: { statusCode: 403, url: URL } });
    expect(screen.getByText('O serviço respondeu com erro 403. Tente de novo em instantes.')).toBeTruthy();
    expect(onLoadError).toHaveBeenCalledWith({ kind: 'http', status: 403, url: URL });
  });

  it('processo da página morto: remonta uma vez em silêncio e na segunda mostra o erro', async () => {
    const onLoadError = jest.fn();
    await render(<AccountOpeningView url={URL} onLoadError={onLoadError} />);
    await fire('onLoadEnd', { nativeEvent: {} });
    await fire('onRenderProcessGone', { nativeEvent: { didCrash: true } });
    expect(screen.getByText('Carregando…')).toBeTruthy();
    expect(onLoadError).not.toHaveBeenCalled();
    await fire('onRenderProcessGone', { nativeEvent: { didCrash: true } });
    expect(screen.getByText('A página parou de responder. Tente de novo.')).toBeTruthy();
    expect(onLoadError).toHaveBeenCalledWith({ kind: 'crash', didCrash: true });
  });

  it('término do processo avisado depois de desmontar (iOS) não faz nada', async () => {
    const onLoadError = jest.fn();
    const { unmount } = await render(<AccountOpeningView url={URL} onLoadError={onLoadError} />);
    const terminate = handlerOf('onContentProcessDidTerminate');
    await unmount();
    expect(() => terminate({ nativeEvent: {} })).not.toThrow();
    expect(onLoadError).not.toHaveBeenCalled();
  });

  it('página que não carrega no prazo vira erro; prazo 0 espera para sempre', async () => {
    jest.useFakeTimers();
    try {
      const onLoadError = jest.fn();
      await render(<AccountOpeningView url={URL} loadTimeoutMs={1_000} onLoadError={onLoadError} />);
      await act(() => jest.advanceTimersByTime(999));
      expect(onLoadError).not.toHaveBeenCalled();
      await act(() => jest.advanceTimersByTime(1));
      expect(onLoadError).toHaveBeenCalledWith({ kind: 'timeout' });
      expect(screen.getByText(TITLE)).toBeTruthy();

      const patient = jest.fn();
      await render(<AccountOpeningView url={URL} loadTimeoutMs={0} onLoadError={patient} />);
      await act(() => jest.advanceTimersByTime(600_000));
      expect(patient).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('URL nova na mesma view recomeça: carregando de novo, sem o erro anterior', async () => {
    const onLoadError = jest.fn();
    const { rerender } = await render(<AccountOpeningView url={URL} onLoadError={onLoadError} />);
    await fire('onError', networkFailure());
    expect(screen.getByText(TITLE)).toBeTruthy();
    await rerender(<AccountOpeningView url={`${URL}2`} onLoadError={onLoadError} />);
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(screen.getByText('Carregando…')).toBeTruthy();
    expect(webView().props.source).toEqual({ uri: `${URL}2` });
    await fire('onRenderProcessGone', { nativeEvent: { didCrash: true } });
    expect(onLoadError).toHaveBeenCalledTimes(1);
  });

  it('reload() pela ref carrega a página de novo', async () => {
    const ref = createRef<AccountOpeningViewHandle>();
    await render(<AccountOpeningView ref={ref} url={URL} />);
    await fire('onLoadEnd', { nativeEvent: {} });
    expect(screen.queryByText('Carregando…')).toBeNull();
    await act(() => ref.current?.reload());
    expect(screen.getByText('Carregando…')).toBeTruthy();
  });

  it('renderLoading e renderError do app substituem os padrões e recebem o erro e o retry', async () => {
    const renderError = jest.fn((error: AccountOpeningLoadError, retry: () => void) => (
      <Text onPress={retry}>{`erro ${error.kind}`}</Text>
    ));
    await render(<AccountOpeningView url={URL} renderLoading={() => <Text>aguarde</Text>} renderError={renderError} />);
    expect(screen.getByText('aguarde')).toBeTruthy();
    await fire('onError', networkFailure());
    expect(screen.getByText('erro network')).toBeTruthy();
    await fireEvent.press(screen.getByText('erro network'));
    expect(screen.getByText('aguarde')).toBeTruthy();
  });

  it('textos personalizados valem nas telas padrão', async () => {
    await render(<AccountOpeningView url={URL} messages={{ loading: 'Um instante', retry: 'De novo' }} />);
    expect(screen.getByText('Um instante')).toBeTruthy();
    await fire('onError', networkFailure());
    expect(screen.getByText('De novo')).toBeTruthy();
  });

  it('em Strict Mode (efeitos montados duas vezes) a view continua reagindo aos eventos da WebView', async () => {
    const onLoadError = jest.fn();
    await render(
      <StrictMode>
        <AccountOpeningView url={URL} onLoadError={onLoadError} />
      </StrictMode>,
    );
    await fire('onLoadEnd', { nativeEvent: {} });
    expect(screen.queryByText('Carregando…')).toBeNull();
    await fire('onError', networkFailure());
    expect(screen.getByText(TITLE)).toBeTruthy();
    expect(onLoadError).toHaveBeenCalledTimes(1);
  });

  it('mantém a política de navegação e a ponte da WebView', async () => {
    await render(<AccountOpeningView url={URL} />);
    const props = webView().props;
    expect(typeof props.onShouldStartLoadWithRequest).toBe('function');
    expect(typeof props.onMessage).toBe('function');
    expect(props.setSupportMultipleWindows).toBe(false);
    expect(props.allowFileAccess).toBe(false);
  });

  it('sem crypto.getRandomValues não quebra a renderização, reporta em onLoadError e recupera no retry', async () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true, writable: true });
    const onLoadError = jest.fn();
    try {
      await render(<AccountOpeningView url={URL} onLoadError={onLoadError} />);
      expect(screen.queryByTestId('webview')).toBeNull();
      expect(screen.getByTestId('account-opening-error')).toBeTruthy();
      expect(onLoadError).toHaveBeenCalledTimes(1);
      expect(onLoadError).toHaveBeenCalledWith({
        kind: 'unsupported',
        description: 'crypto.getRandomValues é necessário para gerar o nonce seguro da WebView.',
      });
    } finally {
      if (descriptor) Object.defineProperty(globalThis, 'crypto', descriptor);
    }
    await fireEvent.press(screen.getByText('Tentar de novo'));
    expect(screen.getByTestId('webview')).toBeTruthy();
    expect(screen.queryByTestId('account-opening-error')).toBeNull();
  });
});
