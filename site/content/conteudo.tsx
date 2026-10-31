import React, { createContext, useContext, useEffect, useState } from 'react';
import PADRAO from './padrao.json';
import { PAINEL_LOGIN_URL } from '../painel';

// Conteúdo do site vindo do Painel Master (Site Institucional).
//
// • Visitante: busca o PUBLICADO em /api/v1/public/site-content. Enquanto não
//   chega — ou se a API estiver fora —, usa padrao.json (o texto original,
//   gerado do backend), então o site nunca fica em branco.
// • Pré-visualização (?preview=1, dentro do iframe do Painel): aceita o
//   rascunho via postMessage, SÓ da origem do Painel e só do frame pai. Nada é
//   gravado nem enviado: é exibição local.

export type Secao = Record<string, any>;
export type RedeSocial = 'INSTAGRAM' | 'FACEBOOK' | 'LINKEDIN' | 'YOUTUBE' | 'TIKTOK';

interface Estado {
  conteudo: Record<string, Secao>;
  redesSociais: { rede: RedeSocial; url: string }[];
  preview: boolean;
}

const API = (import.meta.env.VITE_API_URL as string | undefined) || '/api/v1';
const ORIGEM_PAINEL = (() => { try { return new URL(PAINEL_LOGIN_URL).origin; } catch { return null; } })();
const EM_PREVIEW = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('preview') === '1' && window.parent !== window;

const Ctx = createContext<Estado>({ conteudo: PADRAO as Record<string, Secao>, redesSociais: [], preview: false });

export const ConteudoProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [estado, setEstado] = useState<Estado>({ conteudo: PADRAO as Record<string, Secao>, redesSociais: [], preview: EM_PREVIEW });

  useEffect(() => {
    let ativo = true;
    fetch(`${API}/public/site-content`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        const d = json?.data;
        if (!ativo || !d?.conteudo) return;
        setEstado((e) => ({
          ...e,
          // Em preview quem manda é o rascunho que o Painel envia (todas as seções).
          conteudo: e.preview ? e.conteudo : { ...(PADRAO as Record<string, Secao>), ...d.conteudo },
          redesSociais: Array.isArray(d.redesSociais) ? d.redesSociais : [],
        }));
      })
      .catch(() => { /* sem API: continua com o padrão */ });
    return () => { ativo = false; };
  }, []);

  useEffect(() => {
    if (!EM_PREVIEW || !ORIGEM_PAINEL) return;
    const aoReceber = (e: MessageEvent) => {
      if (e.origin !== ORIGEM_PAINEL || e.source !== window.parent) return;
      const msg = e.data as { tipo?: string; conteudo?: unknown };
      if (msg?.tipo !== 'td-site-preview' || !msg.conteudo || typeof msg.conteudo !== 'object') return;
      const recebido = Object.fromEntries(
        Object.entries(msg.conteudo as Record<string, unknown>).filter(([k, v]) => k in (PADRAO as object) && v && typeof v === 'object'),
      ) as Record<string, Secao>;
      setEstado((s) => ({ ...s, conteudo: { ...s.conteudo, ...recebido } }));
    };
    window.addEventListener('message', aoReceber);
    window.parent.postMessage({ tipo: 'td-site-preview-pronto' }, ORIGEM_PAINEL);
    return () => window.removeEventListener('message', aoReceber);
  }, []);

  return <Ctx.Provider value={estado}>{children}</Ctx.Provider>;
};

/** Conteúdo de uma seção: padrão mesclado com o que veio do Painel (campo novo nunca chega undefined). */
export function useSecao<T extends Secao = Secao>(chave: keyof typeof PADRAO): T {
  const { conteudo } = useContext(Ctx);
  return { ...(PADRAO as Record<string, Secao>)[chave], ...(conteudo[chave] ?? {}) } as T;
}

/** false quando a seção foi ocultada no Painel. */
export const visivel = (s: Secao) => s._visivel !== false;

export const useRedesSociais = () => useContext(Ctx).redesSociais;
export const useEmPreview = () => useContext(Ctx).preview;

/** Envia um formulário do site para a caixa de Leads do Painel. */
export async function enviarLead(dados: Record<string, unknown>): Promise<void> {
  const r = await fetch(`${API}/public/site-leads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...dados, pagina: window.location.hash.replace(/^#/, '') || '/' }),
  });
  if (!r.ok) {
    const json = await r.json().catch(() => null);
    throw new Error(json?.message || 'Não foi possível enviar agora. Tente novamente em instantes.');
  }
}

/* ─── Links: página interna, âncora da página, ou endereço externo ─────── */

export const linkInterno = (link: string) => link.startsWith('/');
export const linkAncora = (link: string) => link.startsWith('#');
export const rolarPara = (id: string) => document.getElementById(id.replace(/^#/, ''))?.scrollIntoView({ behavior: 'smooth' });

/** Telefone exibido → href tel: (assume Brasil quando não tem DDI). */
export function telHref(telefone: string): string {
  const d = telefone.replace(/\D/g, '');
  return `tel:+${d.length <= 11 ? `55${d}` : d}`;
}
