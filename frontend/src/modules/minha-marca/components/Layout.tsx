import React, { Suspense, useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { AlertTriangle, Building2, Loader2, Lock, Monitor, Palette, RotateCcw, Save, Smartphone } from "lucide-react";
import { CardGlow } from "../../../components/ui/card-glow";
import { MarcaProvider, ROTULO_CAMPO, useMarca } from "../MarcaContext";
import { PreviaApp } from "./PreviaApp";
import { PreviaPainel } from "./PreviaPainel";

export const ACCENT = "#A855F7";

const ABAS = [
  { label: "Visão geral", to: "/minha-marca", end: true },
  { label: "Identidade", to: "/minha-marca/identidade" },
  { label: "Imagens", to: "/minha-marca/imagens" },
  { label: "Cores", to: "/minha-marca/cores" },
  { label: "Tipografia", to: "/minha-marca/tipografia" },
  { label: "Painel", to: "/minha-marca/painel" },
  { label: "Histórico", to: "/minha-marca/historico" },
];

/** Pílulas das subpáginas — mesmo padrão do Site Institucional / Central de Atendimento. */
const MarcaTopNav: React.FC<{ alterados: number }> = ({ alterados }) => (
  <nav aria-label="Seções da Minha Marca" className="relative flex flex-nowrap gap-2 overflow-x-auto rounded-xl border border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950 p-1.5">
    <CardGlow accent={ACCENT} />
    {ABAS.map((aba) => (
      <NavLink
        key={aba.to}
        to={aba.to}
        end={aba.end}
        className={({ isActive }) =>
          `relative shrink-0 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 ${
            isActive
              ? "border-[#0047DD] bg-[#0055FF] text-white shadow-[0_0_14px_#3C82FFAA]"
              : "border-transparent bg-neutral-800/60 text-neutral-300 hover:border-[#0047DD] hover:bg-[#0055FF]/90 hover:text-white"
          }`
        }
      >
        {aba.label}
        {aba.end && alterados > 0 && <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 text-[10px] font-extrabold text-black">{alterados}</span>}
      </NavLink>
    ))}
  </nav>
);

type AlvoPrevia = "app" | "painel";

/** Conteúdo da subpágina + prévia fixa ao lado (telas largas): aplicativo ou painel. */
export const ComPrevia: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { form } = useMarca();
  const [alvo, setAlvo] = useState<AlvoPrevia>("app");
  return (
    <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-8">{children}</div>
      <aside className="xl:sticky xl:top-4 xl:self-start">
        <div className="relative overflow-hidden rounded-2xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-5" style={{ boxShadow: `0 24px 60px -40px ${form.primaryColor}` }}>
          <CardGlow accent={form.primaryColor} secondary={form.accentColor} />
          <div role="tablist" aria-label="O que pré-visualizar" className="relative mb-4 grid grid-cols-2 rounded-xl border border-neutral-800 bg-neutral-950 p-1">
            {([["app", Smartphone, "Aplicativo"], ["painel", Monitor, "Painel"]] as const).map(([id, Icone, rotulo]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={alvo === id}
                onClick={() => setAlvo(id)}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${alvo === id ? "bg-white text-neutral-900" : "text-neutral-400 hover:text-white"}`}
              >
                <Icone size={13} /> {rotulo}
              </button>
            ))}
          </div>
          {alvo === "app" ? (
            <div className="relative"><PreviaApp marca={form} /></div>
          ) : (
            <div className="relative space-y-3">
              <PreviaPainel marca={form} ativo={form.painelUsaMarca} compacta />
              <p className="text-center text-[11px] text-neutral-400">
                {form.painelUsaMarca ? "A equipe da operação vê o painel assim." : <>Marca no painel desligada — ligue em <NavLink to="/minha-marca/painel" className="font-semibold text-[#6B9BFF] hover:underline">Painel</NavLink>.</>}
              </p>
            </div>
          )}
          <p className="relative mt-4 text-center text-[11px] text-neutral-500">Atualiza enquanto você edita.</p>
        </div>
      </aside>
    </div>
  );
};

const EstadoCartao: React.FC<{ icone: React.ReactNode; titulo: string; texto: string; cor?: string; acao?: React.ReactNode }> = ({ icone, titulo, texto, cor = ACCENT, acao }) => (
  <div className="relative flex max-w-2xl flex-col items-start gap-3 overflow-hidden rounded-2xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-6">
    <CardGlow accent={cor} />
    <span className="relative flex h-11 w-11 items-center justify-center rounded-xl" style={{ background: `${cor}1f`, color: cor }}>{icone}</span>
    <h2 className="relative text-lg font-semibold">{titulo}</h2>
    <p className="relative text-sm text-neutral-400">{texto}</p>
    {acao && <div className="relative">{acao}</div>}
  </div>
);

const Conteudo: React.FC = () => {
  const m = useMarca();

  return (
    <div className="space-y-8 p-6 pb-32 text-white">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ background: `${ACCENT}1f`, color: ACCENT, boxShadow: `0 0 18px ${ACCENT}44` }}>
            <Palette size={20} />
          </span>
          <div className="space-y-1">
            <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold">
              Minha Marca
              <span className="rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]" style={{ borderColor: `${ACCENT}66`, color: ACCENT, background: `${ACCENT}14` }}>White Label</span>
            </h1>
            <p className="max-w-2xl text-sm text-neutral-400">A identidade visual do aplicativo da operação — e, se quiser, do painel.</p>
          </div>
        </div>
        {m.ehMatriz && m.operacoesWL.length > 0 && (
          <label className="flex shrink-0 flex-col gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
            <span className="flex items-center gap-1.5"><Building2 size={12} /> Operação White Label</span>
            <select
              value={m.alvo}
              onChange={(e) => m.trocarAlvo(e.target.value)}
              className="h-10 min-w-[240px] rounded-lg border border-neutral-700 bg-neutral-950 px-3 text-sm font-normal normal-case tracking-normal text-white outline-none focus:border-blue-500"
            >
              {m.operacoesWL.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
        )}
      </div>

      {m.estado === "sem-operacao" ? (
        <EstadoCartao icone={<Building2 size={22} />} titulo="Nenhuma operação White Label cadastrada" texto="A Minha Marca é exclusiva de operações White Label. Cadastre uma operação desse tipo em Franquias para configurar a marca dela." />
      ) : m.estado === "carregando" ? (
        <div className="flex items-center gap-3 rounded-2xl border border-neutral-800 bg-neutral-900 p-6 text-sm text-neutral-400"><Loader2 size={18} className="animate-spin text-[#3C82FF]" /> Carregando a identidade visual…</div>
      ) : m.estado === "erro" ? (
        <EstadoCartao
          icone={<AlertTriangle size={22} />}
          cor="#EF4444"
          titulo="Não foi possível carregar a identidade visual"
          texto={m.erroCarga ?? ""}
          acao={<button onClick={m.recarregar} className="rounded-lg border border-red-800/50 bg-red-900/30 px-3 py-1.5 text-xs font-semibold text-red-200 transition hover:bg-red-900/50">Tentar novamente</button>}
        />
      ) : m.estado === "nao-white-label" ? (
        <EstadoCartao icone={<Lock size={22} />} titulo="Recurso exclusivo de operações White Label" texto={`A operação ${m.branding?.tenantName ?? ""} usa a marca da rede TechDriver. Nome do app, logo, cores e fonte próprios estão disponíveis só para operações White Label.`} />
      ) : (
        <>
          <MarcaTopNav alterados={m.alterados.length} />
          {!m.podeEditar && (
            <p className="flex items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-3 text-sm text-neutral-400">
              <Lock size={15} /> Somente leitura: a marca é alterada pelo administrador da operação ou pela Matriz.
            </p>
          )}
          {/* Suspense aqui (e não acima do layout): trocar de subpágina não desmonta o
              MarcaProvider, então as alterações pendentes sobrevivem à navegação. */}
          <Suspense fallback={<div className="flex items-center gap-3 py-10 text-sm text-neutral-400"><Loader2 size={18} className="animate-spin text-[#3C82FF]" /> Carregando…</div>}>
            <Outlet />
          </Suspense>
        </>
      )}

      {/* Barra de salvar — única para todas as subpáginas; só aparece com alterações */}
      {m.estado === "pronto" && m.podeEditar && (m.alterados.length > 0 || m.salvando) && (
        <div className="fixed bottom-5 left-1/2 z-30 w-[min(760px,calc(100%-2rem))] -translate-x-1/2">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#3C82FF]/50 bg-neutral-900/95 px-5 py-3.5 shadow-2xl backdrop-blur">
            <span className="min-w-0 flex-1 text-sm">
              <span className="font-semibold text-amber-300">{m.alterados.length} {m.alterados.length === 1 ? "alteração não salva" : "alterações não salvas"}</span>
              <span className="block truncate text-xs text-neutral-400">{m.alterados.map((k) => ROTULO_CAMPO[k]).join(" · ")}</span>
            </span>
            <button type="button" onClick={m.descartar} className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-sm font-semibold text-neutral-200 transition hover:border-neutral-600">
              <RotateCcw size={14} /> Descartar
            </button>
            <button
              type="button"
              onClick={() => void m.salvar()}
              disabled={m.salvando}
              className="inline-flex items-center gap-2 rounded-xl border border-[#0047DD] bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white shadow-[0_0_18px_-6px_#3C82FF] transition hover:bg-[#1A6BFF] disabled:opacity-50"
            >
              {m.salvando ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} {m.salvando ? "Salvando…" : "Salvar marca"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// As 4 fontes homologadas além da Inter (já carregada pelo painel) — só para a prévia ser fiel.
const FONTES_LINK_ID = "minha-marca-fontes";
const useFontesHomologadas = () => {
  useEffect(() => {
    if (document.getElementById(FONTES_LINK_ID)) return;
    const link = document.createElement("link");
    link.id = FONTES_LINK_ID;
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Lato:wght@400;700&family=Nunito:wght@400;700&family=Poppins:wght@400;600;700&family=Roboto:wght@400;500;700&display=swap";
    document.head.appendChild(link);
  }, []);
};

/** Raiz do módulo: provê o estado compartilhado e renderiza a subpágina ativa. */
const MinhaMarcaLayout: React.FC = () => {
  useFontesHomologadas();
  return (
    <MarcaProvider>
      <Conteudo />
    </MarcaProvider>
  );
};

export default MinhaMarcaLayout;
