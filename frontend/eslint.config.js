import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const FEATURES = ['catalog', 'checkout', 'orders', 'account', 'admin'];

const featureBoundaryConfigs = FEATURES.map((feature) => {
  const otherFeatures = FEATURES.filter((f) => f !== feature);
  const forbiddenFeaturePatterns = otherFeatures.flatMap((other) => [
    `../${other}/**`,
    `../../${other}/**`,
    `../../../${other}/**`,
    `**/features/${other}/**`,
  ]);

  return {
    files: [`src/features/${feature}/**/*.{ts,tsx}`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: forbiddenFeaturePatterns,
              message:
                'Features must not import each other. Move shared code to src/shared.',
            },
            {
              group: ['../app/**', '../../app/**', '../../../app/**', '**/app/**'],
              message:
                'Features must not import from src/app. Pass callbacks via props or move shared state to src/shared.',
            },
          ],
        },
      ],
    },
  };
});

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
      'no-restricted-globals': [
        'error',
        {
          name: 'fetch',
          message:
            'Centralize HTTP access: use httpRequest from src/shared/api/httpClient.ts instead of calling fetch directly.',
        },
      ],
    },
  },
  {
    files: ['src/shared/api/httpClient.ts'],
    rules: {
      'no-restricted-globals': 'off',
    },
  },
  {
    files: ['src/shared/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '../features/**',
                '../../features/**',
                '../../../features/**',
                '**/features/**',
                '../app/**',
                '../../app/**',
                '../../../app/**',
                '**/app/**',
              ],
              message: 'src/shared must remain independent and never import from features or app.',
            },
          ],
        },
      ],
    },
  },
  ...featureBoundaryConfigs
);
