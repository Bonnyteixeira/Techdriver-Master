import { Platform } from 'react-native';
import * as Application from 'expo-application';
import { api } from '@core/api/axios';
import { Endpoints, ActorBase } from '@core/api/endpoints';
import { Env } from '@core/config/env';
import { createCache } from '@core/cache/withCache';

export interface AboutListItem {
  titulo: string;
  icone?: string | null;
  descricao?: string | null;
}

export interface AboutPolicy {
  id: string;
  tipo: string;
  versao: string | null;
  data: string | null;
  conteudo: string | null;
  temArquivo: boolean;
  arquivoNome: string | null;
}

export interface AboutPayload {
  institucional: {
    descricao: string | null;
    missao: string | null;
    tecnologiaItens: AboutListItem[];
    segurancaItens: AboutListItem[];
    certificacoes: AboutListItem[];
    licenciamentoTexto: string | null;
    copyrightTexto: string | null;
  };
  contato: {
    telefone: string | null;
    whatsapp: string | null;
    email: string | null;
    website: string | null;
  };
  redesSociais: { rede: string; url: string }[];
  politicas: AboutPolicy[];
  operacao: {
    nome: string;
    cidade: string | null;
    estado: string | null;
    tipo: string;
    dataAdesao: string;
  } | null;
  versao: { dataLancamento: string; notas: string | null } | null;
}

export interface AppBuildInfo {
  versao: string;
  build: string;
  ambiente: string;
  plataforma: 'ANDROID' | 'IOS';
}

/**
 * Versão/build do binário REALMENTE instalado (BR-ABOUT-003) — nunca uma
 * constante no código. Vem do `expo-application`, então acompanha
 * automaticamente o que foi publicado no APK/IPA; a data de lançamento é o
 * único dado que o binário não conhece sobre si e vem do backend.
 *
 * Em Expo Go / dev client os campos nativos podem vir nulos (não há binário
 * próprio do app) — nesse caso mostramos '—' em vez de inventar um número.
 */
export function getAppBuildInfo(): AppBuildInfo {
  return {
    versao: Application.nativeApplicationVersion ?? '—',
    build: Application.nativeBuildVersion ?? '—',
    ambiente: Env.APP_ENV,
    plataforma: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
  };
}

// Cache local (BR-ABOUT-008/009): a tela abre offline com o último conteúdo
// bom conhecido e só sobrescreve o cache quando a rede responde. Sem TTL,
// mesmo motivo do help.service.ts. Prefixo inclui `base` (via createCache)
// pra motorista e passageiro nunca dividirem o mesmo cache no mesmo aparelho.
const withCache = createCache('@techdriver/about-cache/');

// "Sobre o TechDriver" — tela compartilhada entre motorista e passageiro
// (AboutScreen.tsx/LegalDocumentScreen.tsx). O backend tem um controller
// espelhado por perfil sobre o MESMO conteúdo institucional
// (company-driver.controller.ts / company-passenger.controller.ts) — só o
// prefixo da rota muda, por isso a factory em vez de um objeto fixo (mesmo
// padrão de createHelpService).
export function createAboutService(base: ActorBase) {
  return {
    /** Payload completo da tela. Uma requisição só — ver CompanyService.buildAboutPayload. */
    async load(): Promise<AboutPayload> {
      const build = getAppBuildInfo();
      return withCache(`${base}:about`, async () => {
        const { data } = await api.get(Endpoints.ABOUT(base), {
          params: { plataforma: build.plataforma, versao: build.versao, build: build.build },
        });
        return data.data as AboutPayload;
      });
    },

    async getPolicy(id: string): Promise<AboutPolicy & { arquivoBase64: string | null }> {
      return withCache(`${base}:policy:${id}`, async () => {
        const { data } = await api.get(Endpoints.ABOUT_POLICY(base, id));
        return data.data as AboutPolicy & { arquivoBase64: string | null };
      });
    },
  };
}
