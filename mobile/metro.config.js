const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Mantém o comportamento padrão do Expo para evitar regressões de bundling
config.maxWorkers = 4;

module.exports = config;
