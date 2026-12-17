// Expo config plugin: the permissions the journey's capture needs, written at `expo prebuild`. In Expo Go nothing
// runs here (the Go app already holds them). Use it in app.json:
//   "plugins": [["@payzu/onboarding-react-native", { "cameraPermissionText": "..." }]]
const { AndroidConfig, createRunOncePlugin, withInfoPlist } = require('expo/config-plugins');
const { name, version } = require('./package.json');

const CAMERA_TEXT = 'Usamos a câmera para fotografar seu documento e sua selfie na abertura de conta.';
const MOTION_TEXT = 'Usamos os sensores de movimento para orientar a captura do documento.';
const CAMERA_PERMISSION = 'android.permission.CAMERA';

const withAccountOpening = (config, options = {}) => {
  const withPlist = withInfoPlist(config, (plist) => {
    const results = plist.modResults;
    results.NSCameraUsageDescription = options.cameraPermissionText ?? results.NSCameraUsageDescription ?? CAMERA_TEXT;
    results.NSMotionUsageDescription = options.motionPermissionText ?? results.NSMotionUsageDescription ?? MOTION_TEXT;
    if (options.microphonePermissionText) results.NSMicrophoneUsageDescription = options.microphonePermissionText;
    return plist;
  });
  return AndroidConfig.Permissions.withPermissions(withPlist, [CAMERA_PERMISSION]);
};

module.exports = createRunOncePlugin(withAccountOpening, name, version);
