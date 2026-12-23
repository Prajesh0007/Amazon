import js from '@eslint/js'
import globals from 'globals'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    plugins: { react },
    languageOptions: {
      ecmaVersion: 'latest',
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    settings: { react: { version: '19' } },
    rules: {
      'no-unused-vars': ['error', { ignoreRestSiblings: true }],
      // A component used without an import used to crash the page in production. Now it fails the check.
      'react/jsx-no-undef': 'error',
      'react/jsx-uses-vars': 'error',
      'react/jsx-key': 'error',
      'react/jsx-no-target-blank': 'error',
      'react/jsx-no-script-url': 'error',
      'react/no-danger': 'error',
    },
  },
  {
    // Third-party components and 3D parts export helpers next to components.
    files: ['src/components/reactbits/**', 'src/three/**'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
  {
    // React Bits writes the latest props to a ref while rendering. Kept as its authors wrote it.
    files: ['src/components/reactbits/**'],
    rules: { 'react-hooks/refs': 'off', 'react-hooks/set-state-in-effect': 'off', 'react-hooks/exhaustive-deps': 'off', 'react-hooks/purity': 'off', 'react-hooks/immutability': 'off' },
  },
  {
    files: ['vite.config.js'],
    languageOptions: { globals: globals.node },
  },
])
