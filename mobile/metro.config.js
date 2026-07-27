const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Aumenta o limite de workers para aproveitar múltiplos cores
config.maxWorkers = 4;


// Resolve extensões — garante que .ts/.tsx são priorizados
config.resolver.sourceExts = [
  'tsx', 'ts', 'jsx', 'js', 'json',
];

module.exports = config;
