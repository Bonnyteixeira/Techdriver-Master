import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  server: {
    port: 5174,
    strictPort: true,
    host: '0.0.0.0',
    // O site é a porta de entrada do sistema: abre no navegador ao rodar.
    open: true,
    // Conteúdo, imagens e formulários vêm do backend (só as rotas públicas).
    proxy: {
      '/api/v1/public': { target: process.env.API_PROXY_TARGET || 'http://localhost:3001', changeOrigin: true },
    },
  },
  // Isola do postcss.config.js da raiz (Tailwind do painel) — o Vite procura
  // a config de PostCSS subindo os diretórios.
  css: { postcss: {} },
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
