// The least of `expo/config-plugins` the plugin touches: each `with*` runs the mod at once and writes the result
// back into the config, the way `expo prebuild` would, without installing Expo.
const withInfoPlist = (config, action) => {
  const ios = config.ios ?? {};
  const result = action({ ...config, modResults: { ...(ios.infoPlist ?? {}) } });
  return { ...config, ios: { ...ios, infoPlist: result.modResults } };
};

const withPermissions = (config, permissions) => {
  const android = config.android ?? {};
  const current = android.permissions ?? [];
  const added = permissions.filter((permission) => !current.includes(permission));
  return { ...config, android: { ...android, permissions: [...current, ...added] } };
};

const createRunOncePlugin = (plugin) => plugin;

module.exports = { withInfoPlist, AndroidConfig: { Permissions: { withPermissions } }, createRunOncePlugin };
