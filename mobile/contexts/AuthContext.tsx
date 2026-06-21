import React, { createContext, useCallback, useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { authService } from '../services/auth.service';
import type { DadosCadastro, ModoAtivo, Usuario } from '../types';
import { extrairMensagemErro } from '../services/api';

interface AuthContextData {
  usuario: Usuario | null;
  carregando: boolean;
  erro: string | null;
  login: (email: string, senha: string) => Promise<void>;
  cadastrar: (dados: DadosCadastro) => Promise<void>;
  logout: () => Promise<void>;
  alternarModo: (modo: ModoAtivo) => Promise<void>;
  limparErro: () => void;
}

export const AuthContext = createContext<AuthContextData>({} as AuthContextData);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  // Restaura sessão salva no SecureStore ao iniciar o app
  useEffect(() => {
    void restaurarSessao();
  }, []);

  const restaurarSessao = async () => {
    try {
      const token = await SecureStore.getItemAsync('access_token');
      if (token) {
        const perfil = await authService.meuPerfil();
        setUsuario(perfil);
      }
    } catch {
      await limparTokens();
    } finally {
      setCarregando(false);
    }
  };

  const salvarTokens = async (accessToken: string, refreshToken: string) => {
    await SecureStore.setItemAsync('access_token', accessToken);
    await SecureStore.setItemAsync('refresh_token', refreshToken);
  };

  const limparTokens = async () => {
    await SecureStore.deleteItemAsync('access_token');
    await SecureStore.deleteItemAsync('refresh_token');
  };

  const login = useCallback(async (email: string, senha: string) => {
    try {
      setErro(null);
      setCarregando(true);
      const resposta = await authService.login(email, senha);
      await salvarTokens(resposta.accessToken, resposta.refreshToken);
      setUsuario(resposta.usuario);
    } catch (e) {
      setErro(extrairMensagemErro(e));
      throw e;
    } finally {
      setCarregando(false);
    }
  }, []);

  const cadastrar = useCallback(async (dados: DadosCadastro) => {
    try {
      setErro(null);
      setCarregando(true);
      const resposta = await authService.cadastrar(dados);
      await salvarTokens(resposta.accessToken, resposta.refreshToken);
      setUsuario(resposta.usuario);
    } catch (e) {
      setErro(extrairMensagemErro(e));
      throw e;
    } finally {
      setCarregando(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // ignora erro de logout — limpa local de qualquer forma
    } finally {
      await limparTokens();
      setUsuario(null);
    }
  }, []);

  const alternarModo = useCallback(async (modo: ModoAtivo) => {
    try {
      setErro(null);
      const atualizado = await authService.alternarModo(modo);
      setUsuario(atualizado);
    } catch (e) {
      setErro(extrairMensagemErro(e));
      throw e;
    }
  }, []);

  const limparErro = useCallback(() => setErro(null), []);

  return (
    <AuthContext.Provider
      value={{
        usuario,
        carregando,
        erro,
        login,
        cadastrar,
        logout,
        alternarModo,
        limparErro,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
