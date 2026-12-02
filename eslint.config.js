// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // functions/ là package riêng (có node_modules + tsconfig riêng) — không lint từ root
    ignores: ['dist/*', 'functions/*', '.expo/*'],
  },
]);
