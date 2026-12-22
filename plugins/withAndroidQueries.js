const { withAndroidManifest } = require('expo/config-plugins');

const SCHEMES = ['google.navigation', 'geo', 'tel', 'https'];
const PACKAGES = ['com.google.android.apps.maps'];

module.exports = function withAndroidQueries(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    if (!Array.isArray(manifest.queries)) manifest.queries = [];
    manifest.queries.push({
      package: PACKAGES.map((name) => ({ $: { 'android:name': name } })),
      intent: SCHEMES.map((scheme) => ({
        action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
        data: [{ $: { 'android:scheme': scheme } }],
      })),
    });
    return cfg;
  });
};
