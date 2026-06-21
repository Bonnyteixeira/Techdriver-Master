import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import * as SecureStore from 'expo-secure-store';
import { api } from '../api/axios';
import { socketService } from '../socket/socketService';

export type PerfilAtivo = 'passageiro' | 'motorista';

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  telefone?: string;
  perfilAtivo: PerfilAtivo;
  possuiPerfilMotorista: boolean;
  cidadeId?: string;
  cidadeNome?: string;
  avaliacao?: number;
}

interface AuthContextData {
  usuario: Usuario | null;
  carregando: boolean;
  login: (params: { login: string; senha: string }) => Promise<void>;
  cadastrar: (dados: CadastroDTO) => Promise<void>;
  logout: () => Promise<void>;
  alternarModo: (modo: PerfilAtivo) => Promise<void>;
}

export interface CadastroDTO {
  nome: string;
  cpf: string;
  email: string;
  telefone: string;
  senha: string;
  cidadeId: string;
  perfil: PerfilAtivo;
}

const AuthContext = createContext<AuthContextData>({} as AuthContextData);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [carregando, setCarregando] = useState(true);

  const carregarSessao = useCallback(async () => {
    try {
      const token = await SecureStore.getItemAsync('access_token');
      const dadosStr = await SecureStore.getItemAsync('usuario_dados');
      if (token && dadosStr) {
        setUsuario(JSON.parse(dadosStr));
        void socketService.connect();
      }
    } catch {
      // sessão inválida — ignora
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => { carregarSessao(); }, [carregarSessao]);

  const salvarSessao = async (accessToken: string, refreshToken: string, user: Usuario) => {
    await SecureStore.setItemAsync('access_token', accessToken);
    await SecureStore.setItemAsync('refresh_token', refreshToken);
    await SecureStore.setItemAsync('usuario_dados', JSON.stringify(user));
    setUsuario(user);
    void socketService.connect();
  };

  const login = async ({ login: loginVal, senha }: { login: string; senha: string }) => {
    const { data } = await api.post('/auth/login', { login: loginVal, senha });
    await salvarSessao(data.accessToken, data.refreshToken, data.usuario);
  };

  const cadastrar = async (dados: CadastroDTO) => {
    const { data } = await api.post('/auth/registrar', dados);
    await salvarSessao(data.accessToken, data.refreshToken, data.usuario);
  };

  const logout = async () => {
    try { await api.post('/auth/logout'); } catch { /* ignora */ }
    socketService.disconnect();
    await SecureStore.deleteItemAsync('access_token');
    await SecureStore.deleteItemAsync('refresh_token');
    await SecureStore.deleteItemAsync('usuario_dados');
    setUsuario(null);
  };

  const alternarModo = async (modo: PerfilAtivo) => {
    await api.patch('/usuarios/me/perfil-ativo', { perfilAtivo: modo });
    if (usuario) {
      const atualizado = { ...usuario, perfilAtivo: modo };
      setUsuario(atualizado);
      await SecureStore.setItemAsync('usuario_dados', JSON.stringify(atualizado));
    }
  };

  return (
    <AuthContext.Provider value={{ usuario, carregando, login, cadastrar, logout, alternarModo }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
