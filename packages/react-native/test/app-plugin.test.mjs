import assert from 'node:assert/strict';
import Module, { createRequire } from 'node:module';
import { describe, it } from 'node:test';

// `expo/config-plugins` is not installed here: the plugin is loaded against a stub that runs the mods at once.
const require = createRequire(import.meta.url);
const stub = require.resolve('./support/expo-config-plugins.cjs');
const resolve = Module._resolveFilename;
Module._resolveFilename = function resolveWithStub(request, ...rest) {
  return request === 'expo/config-plugins' ? stub : resolve.call(this, request, ...rest);
};
const withAccountOpening = require('../app.plugin.js');

describe('plugin de config do Expo', () => {
  it('escreve os textos de câmera e movimento no Info.plist e a permissão de câmera no Android', () => {
    const config = withAccountOpening({ name: 'app', slug: 'app' });
    assert.equal(
      config.ios.infoPlist.NSCameraUsageDescription,
      'Usamos a câmera para fotografar seu documento e sua selfie na abertura de conta.',
    );
    assert.equal(
      config.ios.infoPlist.NSMotionUsageDescription,
      'Usamos os sensores de movimento para orientar a captura do documento.',
    );
    assert.equal(config.ios.infoPlist.NSMicrophoneUsageDescription, undefined);
    assert.deepEqual(config.android.permissions, ['android.permission.CAMERA']);
  });

  it('texto que o app já tem fica; opção do plugin vence os dois', () => {
    const kept = withAccountOpening({ ios: { infoPlist: { NSCameraUsageDescription: 'Do app' } } });
    assert.equal(kept.ios.infoPlist.NSCameraUsageDescription, 'Do app');
    const chosen = withAccountOpening(
      { ios: { infoPlist: { NSCameraUsageDescription: 'Do app' } } },
      { cameraPermissionText: 'Da opção', motionPermissionText: 'Movimento', microphonePermissionText: 'Microfone' },
    );
    assert.equal(chosen.ios.infoPlist.NSCameraUsageDescription, 'Da opção');
    assert.equal(chosen.ios.infoPlist.NSMotionUsageDescription, 'Movimento');
    assert.equal(chosen.ios.infoPlist.NSMicrophoneUsageDescription, 'Microfone');
  });

  it('não repete a permissão de câmera nem apaga as outras', () => {
    const config = withAccountOpening({
      android: { permissions: ['android.permission.CAMERA', 'android.permission.INTERNET'] },
    });
    assert.deepEqual(config.android.permissions, ['android.permission.CAMERA', 'android.permission.INTERNET']);
  });
});
