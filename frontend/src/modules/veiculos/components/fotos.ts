import { useEffect, useState } from "react";
import {
  baixarFotoVeiculo, enviarFotoVeiculo, listarFotosVeiculo, listarPosicoesFotoVeiculo, PosicaoFotoVeiculo, removerFotoVeiculo, TipoFotoVeiculo,
} from "../../../services/veiculos.service";
import { DetalhesExtrasVeiculo } from "../../../services/veiculos-mock.service";

/* Fotos do veículo — as posições (e portanto a quantidade) são configuração
   da plataforma, lidas de GET /veiculos/fotos/posicoes: o formulário, a
   galeria e o contador são montados a partir delas, nada fixo aqui. A posição
   `principal` é a foto `veiculos.fotoUrl` (a mesma do app e da listagem); as
   demais ficam na galeria do backend (GET/PUT/DELETE /veiculos/:id/fotos). */

/** Fotos no formulário: código da posição → data URL nova, URL exibível já salva, ou "" (sem foto). */
export type FotosForm = Record<TipoFotoVeiculo, string>;

/** Foto pronta para exibir na galeria. */
export interface FotoGaleria {
  tipo: TipoFotoVeiculo;
  rotulo: string;
  url: string;
  /** Existe só no localStorage deste navegador (cadastro anterior à galeria no servidor). */
  local?: boolean;
}

// Uma leitura por sessão: a configuração só muda com nova versão da API.
let cachePosicoes: Promise<PosicaoFotoVeiculo[]> | null = null;
export const carregarPosicoes = () => {
  if (!cachePosicoes) cachePosicoes = listarPosicoesFotoVeiculo().catch((e) => { cachePosicoes = null; throw e; });
  return cachePosicoes;
};

/** Posições de foto configuradas pela plataforma. `erro` true = não foi possível ler (o formulário avisa em vez de inventar posições). */
export const usePosicoesFoto = () => {
  const [posicoes, setPosicoes] = useState<PosicaoFotoVeiculo[] | null>(null);
  const [erro, setErro] = useState(false);
  useEffect(() => {
    let ativo = true;
    carregarPosicoes().then((p) => { if (ativo) setPosicoes(p); }).catch(() => { if (ativo) setErro(true); });
    return () => { ativo = false; };
  }, []);
  return { posicoes, erro, carregando: !posicoes && !erro };
};

export const posicaoPrincipal = (posicoes: PosicaoFotoVeiculo[]) => posicoes.find((p) => p.principal) ?? null;

const LADO_MAX = 1600;

/**
 * Reduz a foto antes do envio (lado maior ≤ 1600 px, JPEG 85%): foto de
 * celular tem 4–8 MB; assim fica bem abaixo do limite de 3 MB do servidor
 * sem perda visível. Arquivo que não é imagem é recusado aqui mesmo.
 */
export const reduzirImagem = (arquivo: File): Promise<string> => new Promise((ok, erro) => {
  if (!["image/png", "image/jpeg", "image/webp"].includes(arquivo.type)) return erro(new Error("Formato não aceito — envie JPG, PNG ou WEBP."));
  const url = URL.createObjectURL(arquivo);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    const escala = Math.min(1, LADO_MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * escala);
    canvas.height = Math.round(img.naturalHeight * escala);
    const ctx = canvas.getContext("2d");
    if (!ctx) return erro(new Error("Não foi possível processar a imagem."));
    ctx.fillStyle = "#FFFFFF"; // PNG transparente → fundo branco no JPEG
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    ok(canvas.toDataURL("image/jpeg", 0.85));
  };
  img.onerror = () => { URL.revokeObjectURL(url); erro(new Error("Arquivo de imagem inválido.")); };
  img.src = url;
});

/** Fotos da galeria no servidor, já como object URLs exibíveis (por código de posição). */
export const carregarFotosServidor = async (veiculoId: string): Promise<FotosForm> => {
  const lista = await listarFotosVeiculo(veiculoId);
  const pares = await Promise.all(lista.map(async (f) => [f.tipo, await baixarFotoVeiculo(veiculoId, f.id).catch(() => null)] as const));
  return Object.fromEntries(pares.filter(([, url]) => !!url)) as FotosForm;
};

/** Fotos que versões anteriores do formulário guardaram só no localStorage (posições da época). */
export const fotosLegadas = (extras: DetalhesExtrasVeiculo | null): FotosForm => {
  if (!extras) return {};
  const r: FotosForm = {};
  if (extras.fotoTraseira) r.TRASEIRA = extras.fotoTraseira;
  if (extras.fotoLateralDireita) r.LATERAL_DIREITA = extras.fotoLateralDireita;
  if (extras.fotoLateralEsquerda) r.LATERAL_ESQUERDA = extras.fotoLateralEsquerda;
  if (extras.fotoInterna) r.INTERNA = extras.fotoInterna;
  return r;
};

/** Os campos de foto legados do localStorage, zerados (depois de migrados ao servidor). */
export const SEM_FOTOS_LEGADAS = { fotoTraseira: "", fotoLateralDireita: "", fotoLateralEsquerda: "", fotoInterna: "" };

/**
 * Leva as fotos da galeria (posições não principais) ao servidor. `originais`
 * são os valores com que o formulário abriu: valor igual = não mexeu; data URL
 * nova = enviar; vazio = remover. Devolve os rótulos que falharam.
 */
export const sincronizarFotos = async (
  veiculoId: string,
  posicoes: PosicaoFotoVeiculo[],
  valores: FotosForm,
  originais: FotosForm,
  /** Posições que já existem no servidor (para saber se "vazio" precisa de DELETE). */
  noServidor: Record<TipoFotoVeiculo, boolean>,
): Promise<string[]> => {
  const falhas: string[] = [];
  await Promise.all(posicoes.filter((p) => !p.principal).map(async (p) => {
    const valor = valores[p.tipo] ?? "";
    const original = originais[p.tipo] ?? "";
    // Igual ao original: nada a fazer, exceto foto antiga só do navegador (data URL) ainda não enviada.
    if (valor === original && !(valor.startsWith("data:") && !noServidor[p.tipo])) return;
    try {
      if (valor.startsWith("data:")) await enviarFotoVeiculo(veiculoId, p.tipo, valor, `${p.tipo.toLowerCase()}.jpg`);
      else if (!valor && noServidor[p.tipo]) await removerFotoVeiculo(veiculoId, p.tipo);
    } catch {
      falhas.push(p.rotulo);
    }
  }));
  return falhas;
};
