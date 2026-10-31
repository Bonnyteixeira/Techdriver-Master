import React, { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Car, UserRound } from "lucide-react";
import { CardGlow } from "./ui/card-glow";

/**
 * Peças da página de detalhes de uma pessoa cadastrada (Motoristas e
 * Passageiros): cabeçalho com a foto em destaque e o tipo de perfil, campos
 * com tratamento único de "sem informação" e o "Voltar" para a lista.
 */

export type TipoPerfil = "MOTORISTA" | "PASSAGEIRO";

const PERFIL: Record<TipoPerfil, { rotulo: string; cor: string; icone: React.ReactNode }> = {
  MOTORISTA: { rotulo: "Motorista", cor: "#3C82FF", icone: <Car size={13} /> },
  PASSAGEIRO: { rotulo: "Passageiro", cor: "#00C896", icone: <UserRound size={13} /> },
};

/** Valor ausente: null/undefined, texto vazio ou o "—" que as telas já usam. */
export const semValor = (v: React.ReactNode) => v === null || v === undefined || v === "" || v === "—";

/** Texto exibido para qualquer campo sem informação, igual em todas as telas. */
export const SemInformacao: React.FC = () => <span className="text-neutral-600">Não informado</span>;

/**
 * Mensagem para quando o cadastro não pôde ser lido. 403 é regra de negócio,
 * não falha: o detalhe (GET /:id) é só para papéis de gestão (Matriz,
 * TENANT_ADMIN, MANAGER) e cada franquia só vê os próprios cadastros.
 */
export const mensagemErroPerfil = (e: unknown, quem: "motorista" | "passageiro") => {
  const status = (e as { response?: { status?: number } })?.response?.status;
  if (status === 403) return `Você não tem permissão para ver os detalhes deste ${quem}. A consulta completa é restrita à gestão da franquia dona do cadastro e à Matriz.`;
  if (status === 404 || status === 400) return `${quem === "motorista" ? "Motorista" : "Passageiro"} não encontrado — o cadastro pode ter sido excluído.`;
  return `Não foi possível carregar o ${quem} agora. Tente novamente em instantes.`;
};

/** Papéis que podem abrir a página de detalhes (mesmos @Roles do GET /motoristas/:id e /passageiros/:id). */
export const PAPEIS_DETALHE_PESSOA = ["MASTER_ADMIN", "SUPER_ADMIN", "TENANT_ADMIN", "MANAGER"];

// Colunas `date` (nascimento, vencimento da CNH) chegam como "AAAA-MM-DD": `new Date()`
// as lê como meia-noite UTC e, no fuso do Brasil, mostrava o dia anterior
// (1990-01-01 virava 31/12/1989). Datas puras são formatadas sem fuso.
const DATA_PURA = /^(\d{4})-(\d{2})-(\d{2})$/;
export const dataBR = (iso?: string | null) => {
  if (!iso) return null;
  const pura = DATA_PURA.exec(iso);
  if (pura) return `${pura[3]}/${pura[2]}/${pura[1]}`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString("pt-BR");
};
/** Data já passou? Datas puras comparam com o dia de hoje no fuso local. */
export const dataPassou = (iso?: string | null) => {
  if (!iso) return false;
  if (DATA_PURA.test(iso)) {
    const h = new Date();
    return iso < `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, "0")}-${String(h.getDate()).padStart(2, "0")}`;
  }
  return new Date(iso).getTime() < Date.now();
};
export const moedaBR = (v?: number | string | null) =>
  v === null || v === undefined || v === "" ? null : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const corDoPerfil = (tipo: TipoPerfil) => PERFIL[tipo].cor;

export const Campo: React.FC<{ rotulo: string; valor: React.ReactNode; className?: string; umaLinha?: boolean }> = ({ rotulo, valor, className, umaLinha }) => (
  <div className={`group relative min-w-0 overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-br from-neutral-900/80 to-neutral-950 px-3.5 py-2.5 transition-all duration-300 hover:border-neutral-700 hover:shadow-lg hover:shadow-black/20 ${className ?? ""}`}>
    <span className="pointer-events-none absolute inset-y-0 left-0 w-0.5 bg-[var(--cor-perfil)] opacity-0 transition-opacity duration-300 group-hover:opacity-70" aria-hidden="true" />
    <dt className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">{rotulo}</dt>
    {/* umaLinha (ex.: e-mail): nunca quebra — corta com reticências e mostra o valor completo no title. */}
    <dd
      className={`mt-1 text-sm text-neutral-200 ${umaLinha ? "truncate whitespace-nowrap" : "break-words"}`}
      title={umaLinha && typeof valor === "string" ? valor : undefined}
    >
      {semValor(valor) ? <SemInformacao /> : valor}
    </dd>
  </div>
);

/** Bloco de campos com o efeito de cor do sistema (fio no topo + brilho de canto), na cor do perfil. */
export const GrupoCampos: React.FC<{ titulo: string; icone?: React.ReactNode; tipo?: TipoPerfil; children: React.ReactNode }> = ({ titulo, icone, tipo = "MOTORISTA", children }) => {
  const cor = PERFIL[tipo].cor;
  return (
    <section className="relative overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-4" style={{ ["--cor-perfil" as string]: cor }}>
      <CardGlow accent={cor} />
      <h2 className="relative mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.12em] text-neutral-300">
        {icone && (
          <span className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ background: `${cor}1f`, color: cor, boxShadow: `0 0 12px ${cor}33` }}>
            {icone}
          </span>
        )}
        {titulo}
      </h2>
      <dl className="relative grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">{children}</dl>
    </section>
  );
};

/** Indicador compacto (mesmo vocabulário do StatTile do sistema): brilho no canto, fio luminoso, ícone com sombra. */
export const Indicador: React.FC<{ icone: React.ReactNode; rotulo: string; valor: React.ReactNode; detalhe?: React.ReactNode; cor: string }> = ({ icone, rotulo, valor, detalhe, cor }) => (
  <div className="group relative min-w-0 overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 px-3.5 py-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-700" style={{ boxShadow: `0 14px 32px -26px ${cor}` }}>
    <span className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full opacity-25 blur-2xl transition-opacity duration-300 group-hover:opacity-55" style={{ background: cor }} />
    <span className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${cor}, transparent)` }} />
    <div className="relative flex items-center gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-110" style={{ background: `${cor}1f`, color: cor, boxShadow: `0 0 14px ${cor}33` }}>
        {icone}
      </span>
      <div className="min-w-0">
        <p className="text-xs text-neutral-400">{rotulo}</p>
        <p className="truncate text-lg font-bold leading-tight text-white">{semValor(valor) ? <SemInformacao /> : valor}</p>
      </div>
    </div>
    {detalhe && <p className="relative mt-1.5 truncate text-[11px] text-neutral-500">{detalhe}</p>}
  </div>
);

/**
 * "Voltar" para a lista de origem: volta no histórico quando a página foi
 * aberta de dentro do painel; aberta por link direto (sem histórico), vai
 * para a lista do módulo em vez de sair do sistema.
 */
export const useVoltarParaLista = (lista: string) => {
  const navigate = useNavigate();
  const location = useLocation();
  return () => (location.key !== "default" ? navigate(-1) : navigate(lista));
};

export const BotaoVoltar: React.FC<{ lista: string; rotulo: string }> = ({ lista, rotulo }) => {
  const voltar = useVoltarParaLista(lista);
  return (
    <button type="button" onClick={voltar} className="mb-1 flex items-center gap-1.5 text-xs text-neutral-500 transition hover:text-neutral-300">
      <ArrowLeft size={14} /> {rotulo}
    </button>
  );
};

/** Foto em destaque; sem foto (ou se a imagem falhar), um avatar com a inicial. */
const Foto: React.FC<{ url?: string | null; nome: string; cor: string }> = ({ url, nome, cor }) => {
  const [falhou, setFalhou] = useState(false);
  const classe = "h-24 w-24 shrink-0 rounded-2xl object-cover ring-2 sm:h-28 sm:w-28";
  if (url && !falhou) {
    return <img src={url} alt={`Foto de ${nome}`} onError={() => setFalhou(true)} className={classe} style={{ ["--tw-ring-color" as string]: `${cor}66` }} />;
  }
  return (
    <div
      role="img"
      aria-label={`${nome} não tem foto cadastrada`}
      className={`${classe} flex flex-col items-center justify-center gap-1 bg-neutral-800`}
      style={{ ["--tw-ring-color" as string]: `${cor}33`, color: cor }}
    >
      <span className="text-3xl font-bold">{nome.trim().charAt(0).toUpperCase() || "?"}</span>
      <span className="text-[10px] text-neutral-500">sem foto</span>
    </div>
  );
};

export const PerfilCabecalho: React.FC<{
  tipo: TipoPerfil;
  nome: string;
  email?: string | null;
  fotoUrl?: string | null;
  /** Selos de situação/avaliação já usados pelo módulo. */
  selos?: React.ReactNode;
  children?: React.ReactNode;
}> = ({ tipo, nome, email, fotoUrl, selos, children }) => {
  const p = PERFIL[tipo];
  return (
    <section className="relative overflow-hidden rounded-xl border bg-gradient-to-b from-neutral-900 to-neutral-950 p-4 sm:p-5" style={{ borderColor: `${p.cor}40`, boxShadow: `0 24px 50px -36px ${p.cor}` }}>
      <CardGlow accent={p.cor} secondary="#0055FF" />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center">
        <Foto url={fotoUrl} nome={nome} cor={p.cor} />
        <div className="min-w-0 flex-1 space-y-1.5">
          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em]"
            style={{ borderColor: `${p.cor}55`, background: `${p.cor}1a`, color: p.cor }}
          >
            {p.icone} Perfil de {p.rotulo}
          </span>
          <h2 className="break-words text-xl font-semibold text-white sm:text-2xl">{nome}</h2>
          {email ? <p title={email} className="truncate whitespace-nowrap text-sm text-neutral-400">{email}</p> : <p className="text-sm"><SemInformacao /></p>}
          {selos && <div className="flex flex-wrap items-center gap-2 pt-0.5">{selos}</div>}
        </div>
      </div>
      {children && <div className="relative mt-4">{children}</div>}
    </section>
  );
};
