import axios from 'axios';
import { Env } from '@core/config/env';
import { applyInterceptors } from './interceptors';

export const api = axios.create({
  baseURL: Env.API_URL,
  timeout: Env.API_TIMEOUT_MS,
  headers: { 'Content-Type': 'application/json' },
});

applyInterceptors(api);
