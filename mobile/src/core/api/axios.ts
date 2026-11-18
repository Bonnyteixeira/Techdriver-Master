import axios from 'axios';
import { Env } from '@core/config/env';
import { applyInterceptors } from './interceptors';

export const api = axios.create({
  baseURL: Env.API_URL,
  timeout: Env.API_TIMEOUT_MS,
  headers: { 'Content-Type': 'application/json' },
});

applyInterceptors(api);

// Envios com fotos/documentos (cadastro de passageiro e motorista): cada
// arquivo passa pelo antivírus no backend (ClamAV, até 15s por tentativa,
// 2 tentativas) — o prazo padrão de 10s fazia o app desistir de um cadastro
// que o backend concluía logo depois.
export const TIMEOUT_CADASTRO_MS = 90_000;
