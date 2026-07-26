module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      [
        'module-resolver',
        {
          root: ['.'],
          alias: {
            '@': './src',
            '@modules': './src/modules',
            '@core': './src/core',
            '@shared': './src/shared',
            '@navigation': './src/navigation',
            '@store': './src/store',
            '@types-app': './src/types',
          },
        },
      ],
    ],
  };
};
