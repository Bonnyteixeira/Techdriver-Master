const http = require('http');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Aumenta o limite de workers para aproveitar múltiplos cores
config.maxWorkers = 4;


// Resolve extensões — garante que .ts/.tsx são priorizados. `mjs` no fim é
// necessário pro campo "exports" de pacotes como lucide-react-native, que
// aponta pro entry point real como um arquivo .mjs literal (dist/esm/*.mjs)
// — sem essa extensão na lista, o Metro não reconhece esse arquivo como
// resolvível e quebra com "Unable to resolve" mesmo o arquivo existindo.
config.resolver.sourceExts = [
  'tsx', 'ts', 'jsx', 'js', 'json', 'mjs',
];

// Repassa /backend-proxy/* → http://localhost:3001/* rodando no processo do
// Metro (na máquina do dev, não no device). O Expo já mantém a porta do
// Metro acessível ao device automaticamente — via `adb reverse` no USB
// (independente de como `expo start` é chamado: npx direto, --localhost,
// --lan, script do package.json, tanto faz) ou via IP de LAN no Wi-Fi. Sem
// isso, o app precisava de um SEGUNDO `adb reverse` manual (porta 3001) que
// caía a cada reconexão/restart e não tinha como ser automatizado de forma
// confiável fora de `npm run start`/`android`. Ver src/core/config/env.ts.
const BACKEND_PORT = 3001;
const PROXY_PREFIX = '/backend-proxy';

function backendProxyMiddleware(req, res, next) {
  if (!req.url || !req.url.startsWith(PROXY_PREFIX)) {
    next();
    return;
  }
  const targetPath = req.url.slice(PROXY_PREFIX.length) || '/';
  const proxyReq = http.request(
    { host: 'localhost', port: BACKEND_PORT, path: targetPath, method: req.method, headers: req.headers },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res, { end: true });
    },
  );
  proxyReq.on('error', (err) => {
    res.writeHead(502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ success: false, message: `Backend indisponível via proxy do Metro: ${err.message}` }));
  });
  req.pipe(proxyReq, { end: true });
}

// `unstable_extraMiddleware` não é respeitado pelo dev server do Expo CLI
// (ele monta a própria pilha de middleware por cima do Metro) — o hook que o
// Expo de fato honra é `enhanceMiddleware`, documentado em
// https://docs.expo.dev/guides/customizing-metro/#adding-a-custom-middleware.
config.server = config.server || {};
const originalEnhanceMiddleware = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (metroMiddleware, metroServer) => {
  const upstream = originalEnhanceMiddleware
    ? originalEnhanceMiddleware(metroMiddleware, metroServer)
    : metroMiddleware;
  return (req, res, next) => backendProxyMiddleware(req, res, () => upstream(req, res, next));
};

module.exports = config;
