import { api } from './api';
import type { DadosCadastro, RespostaLogin, Usuario } from '../types';

export const authService = {
  async login(email: string, senha: string): Promise<RespostaLogin> {
    const { data } = await api.post<RespostaLogin>('/auth/login', { email, senha });
    return data;
  },

  async cadastrar(dados: DadosCadastro): Promise<RespostaLogin> {
    const { data } = await api.post<RespostaLogin>('/auth/register', dados);
    return data;
  },

  async logout(): Promise<void> {
    await api.post('/auth/logout');
  },

  async refreshToken(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    const { data } = await api.post('/auth/refresh', { refreshToken });
    return data;
  },

  async recuperarSenha(email: string): Promise<void> {
    await api.post('/auth/forgot-password', { email });
  },

  async redefinirSenha(token: string, novaSenha: string): Promise<void> {
    await api.post('/auth/reset-password', { token, novaSenha });
  },

  async meuPerfil(): Promise<Usuario> {
    const { data } = await api.get<Usuario>('/users/me');
    return data;
  },

  async alternarModo(modo: 'passageiro' | 'motorista'): Promise<Usuario> {
    const { data } = await api.patch<Usuario>('/users/me/modo', { modo });
    return data;
  },

  async atualizarPerfil(dados: Partial<Pick<Usuario, 'nome' | 'telefone' | 'foto'>>): Promise<Usuario> {
    const { data } = await api.put<Usuario>('/users/me', dados);
    return data;
  },

  async alterarSenha(senhaAtual: string, novaSenha: string): Promise<void> {
    await api.post('/users/me/change-password', { senhaAtual, novaSenha });
  },

  async excluirConta(): Promise<void> {
    await api.delete('/users/me');
  },
};
