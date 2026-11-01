import { useEffect, useState, useCallback } from 'react';
import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

export type PublicoTermo = 'PASSAGEIRO' | 'MOTORISTA';

export interface TermoVigente {
  documentType: string;
  versao: string;
  titulo: string;
  conteudo: string;
  obrigatorio: boolean;
}

export interface AceiteTermo {
  documentType: string;
  versao: string;
}

// RN-040 — termos versionados servidos pelo backend (antes o texto era fixo
// no app e a versão gravada sempre '1.0').
export const legalTermsService = {
  async vigentes(publico: PublicoTermo): Promise<TermoVigente[]> {
    const { data } = await api.get(Endpoints.LEGAL_TERMS_PUBLIC, { params: { publico } });
    return data.data ?? [];
  },

  async pendentes(): Promise<TermoVigente[]> {
    const { data } = await api.get(Endpoints.LEGAL_TERMS_ME_PENDING);
    return data.data ?? [];
  },

  async aceitar(aceites: AceiteTermo[]): Promise<TermoVigente[]> {
    const { data } = await api.post(Endpoints.LEGAL_TERMS_ME_ACCEPT, { aceites });
    return data.data?.pendentes ?? [];
  },
};

export function aceitesDe(termos: TermoVigente[]): AceiteTermo[] {
  return termos.map((t) => ({ documentType: t.documentType, versao: t.versao }));
}

// Junta o texto exibido: documentos com o mesmo conteúdo aparecem uma vez só.
export function textoDosTermos(termos: TermoVigente[]): string {
  const vistos = new Set<string>();
  const partes: string[] = [];
  for (const t of termos) {
    if (vistos.has(t.conteudo)) continue;
    vistos.add(t.conteudo);
    partes.push(`${t.titulo} (versão ${t.versao})\n\n${t.conteudo}`);
  }
  return partes.join('\n\n────────\n\n');
}

export function isTermosDefasados(err: any): boolean {
  return err?.response?.status === 409 && err?.response?.data?.code === 'TERMS_VERSION_OUTDATED';
}

export function useTermosVigentes(publico: PublicoTermo) {
  const [termos, setTermos] = useState<TermoVigente[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const recarregar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setTermos(await legalTermsService.vigentes(publico));
    } catch {
      setError('Não foi possível carregar os termos. Verifique sua conexão e tente novamente.');
    } finally {
      setLoading(false);
    }
  }, [publico]);
  useEffect(() => { void recarregar(); }, [recarregar]);
  return { termos, error, loading, recarregar };
}
