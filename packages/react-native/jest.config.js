// Component tests of the view and the hook, rendered by React Native's test renderer. The pure modules keep their
// `node --test` suites over `dist/`.
module.exports = {
  preset: '@react-native/jest-preset',
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|react-native-url-polyfill|@react-native(-community)?)/)',
  ],
  rootDir: __dirname,
  testMatch: ['<rootDir>/test/**/*.test.tsx'],
  moduleNameMapper: {
    '^react-native-webview$': '<rootDir>/test/support/react-native-webview.tsx',
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
};
