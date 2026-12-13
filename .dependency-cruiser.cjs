/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular module dependencies make layering and initialization fragile.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'desktop-no-mobile-imports',
      severity: 'error',
      comment: 'Desktop application code must remain isolated from React Native/Expo mobile modules.',
      from: { path: '^(main\\.js|preload\\.js|js/)' },
      to: { path: '^mobile/' },
    },
    {
      name: 'mobile-no-desktop-imports',
      severity: 'error',
      comment: 'Mobile application code must not import Desktop Electron modules.',
      from: { path: '^mobile/(app|components|hooks|models|repositories|services|state|theme|utils)/' },
      to: { path: '^(main\\.js|preload\\.js|js/)' },
    },
    {
      name: 'no-orphans',
      severity: 'info',
      comment: 'Modules not imported by any entrypoint (excluding browser <script> files loaded via index.html).',
      from: {
        orphan: true,
        pathNot: [
          '(^|/)\\.[^/]+\\.(js|cjs|mjs|json)$',
          '^js/',
          '\\.d\\.ts$',
          '^mobile/app/',
          '^mobile/tests/',
          '^test/',
          '^scripts/',
          '^mobile/scripts/',
          '^mobile/plugins/',
          '^mobile/(eslint\\.config|metro\\.config)\\.js$',
          '^mobile/services/pdf/pdfjsAssets\\.ts$',
        ],
      },
      to: {},
    },
  ],
  options: {
    doNotFollow: {
      path: 'node_modules|mobile/node_modules',
    },
    exclude: {
      path: '^(dist|release|qa|qa-evidence|\\.qa-userdata|mobile/android/build|mobile/android/app/build|mobile/ios)/',
    },
    tsConfig: {
      fileName: 'mobile/tsconfig.json',
    },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
    },
  },
};
