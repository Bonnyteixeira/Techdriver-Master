import React from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, CheckCircle2, Circle, History, Image as ImageIcon, LayoutDashboard, Palette, Sparkles, Type,
} from "lucide-react";
import { CardGlow } from "../../../components/ui/card-glow";
import { useMarca, ROTULO_CAMPO, FormMarca } from "../MarcaContext";
import { ComPrevia } from "../components/Layout";
import { avaliarContraste, textoSobre } from "../components/cores";

/* Visão geral — resumo da marca, o que falta configurar e atalhos para cada subpágina. */

const melhorContraste = (fundo: string) => {
  const branco = avaliarContraste("#FFFFFF", fundo);
  const escuro = avaliarContraste("#111111", fundo);
  return branco.razao >= escuro.razao ? branco : escuro;
};

type Item = { titulo: string; detalhe: string; feito: boolean; opcional?: boolean; to: string };

const VisaoGeral: React.FC = () => {
  const { form: f, branding, historico, alterados } = useMarca();
  const nome = f.appName.trim() || "Seu App";
  const legivel = melhorContraste(f.primaryColor).ok;

  const itens: Item[] = [
    { titulo: "Nome do aplicativo", detalhe: f.appName.trim() ? `“${f.appName.trim()}”` : "Ainda não definido", feito: !!f.appName.trim(), to: "identidade" },
    { titulo: "Logo", detalhe: f.logoUrl ? "Enviado" : "Sem logo: o app mostra a inicial do nome", feito: !!f.logoUrl, to: "imagens" },
    { titulo: "Ícone do app", detalhe: f.iconUrl ? "Enviado" : "Sem ícone: o app usa o logo sobre a cor primária", feito: !!f.iconUrl, to: "imagens" },
    { titulo: "Legibilidade dos botões", detalhe: legivel ? "Contraste adequado (WCAG AA)" : "Texto sobre a cor primária com pouco contraste", feito: legivel, to: "cores" },
    { titulo: "Tela de abertura", detalhe: f.splashUrl ? "Imagem própria" : "Usa o logo sobre as cores da marca", feito: !!f.splashUrl, opcional: true, to: "imagens" },
    { titulo: "Marca no painel", detalhe: f.painelUsaMarca ? "Ligada para a equipe da operação" : "Painel com a marca TechDriver", feito: f.painelUsaMarca, opcional: true, to: "painel" },
  ];
  const obrigatorios = itens.filter((i) => !i.opcional);
  const feitos = obrigatorios.filter((i) => i.feito).length;
  const pct = Math.round((feitos / obrigatorios.length) * 100);
  const ultima = historico[0];

  return (
    <ComPrevia>
      {/* Cartão da marca */}
      <section className="relative overflow-hidden rounded-2xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-6" style={{ boxShadow: `0 24px 60px -44px ${f.primaryColor}` }}>
        <CardGlow accent={f.primaryColor} secondary={f.accentColor} />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
          <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl ring-1 ring-white/10" style={{ background: f.secondaryColor }}>
            {f.logoUrl
              ? <img src={f.logoUrl} alt="" className="h-full w-full object-contain p-2.5" />
              : <span className="text-3xl font-bold" style={{ color: textoSobre(f.secondaryColor), fontFamily: `"${f.fontFamily}", Inter, sans-serif` }}>{nome.charAt(0).toUpperCase()}</span>}
          </span>
          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500">{branding?.tenantName}</p>
              <h2 className="truncate text-2xl font-bold" style={{ fontFamily: `"${f.fontFamily}", Inter, sans-serif` }}>{nome}</h2>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-neutral-400">
              <span className="flex items-center gap-2">
                <span className="flex -space-x-1.5">
                  {[f.primaryColor, f.secondaryColor, f.accentColor].map((c, i) => <span key={i} className="h-5 w-5 rounded-full ring-2 ring-neutral-900" style={{ background: c }} />)}
                </span>
                Paleta
              </span>
              <span className="flex items-center gap-1.5"><Type size={13} /> {f.fontFamily}</span>
              <span className="flex items-center gap-1.5"><LayoutDashboard size={13} /> Painel {f.painelUsaMarca ? "com a marca" : "TechDriver"}</span>
            </div>
          </div>
        </div>
        {alterados.length > 0 && (
          <p className="relative mt-5 rounded-xl border border-amber-700/40 bg-amber-500/5 px-4 py-2.5 text-xs text-amber-200">
            Esta visão já mostra {alterados.length === 1 ? "a alteração ainda não salva" : `as ${alterados.length} alterações ainda não salvas`} ({alterados.map((k) => ROTULO_CAMPO[k as keyof FormMarca]).join(", ")}).
          </p>
        )}
      </section>

      {/* Checklist */}
      <section className="relative overflow-hidden rounded-2xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-6">
        <CardGlow accent="#00C896" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">Configuração da marca</h2>
            <p className="mt-0.5 text-[13px] text-neutral-400">{feitos === obrigatorios.length ? "Tudo o que é essencial está pronto." : `${obrigatorios.length - feitos} ${obrigatorios.length - feitos === 1 ? "item essencial pendente" : "itens essenciais pendentes"}.`}</p>
          </div>
          <span className="text-2xl font-bold tabular-nums text-[#00C896]">{pct}%</span>
        </div>
        <div className="relative mt-4 h-1.5 overflow-hidden rounded-full bg-neutral-800">
          <span className="block h-full rounded-full bg-[#00C896] transition-all duration-500" style={{ width: `${pct}%` }} />
        </div>
        <ul className="relative mt-5 divide-y divide-neutral-800/80">
          {itens.map((i) => (
            <li key={i.titulo}>
              <Link to={i.to} className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-3 transition hover:bg-white/[0.03]">
                {i.feito
                  ? <CheckCircle2 size={18} className="shrink-0 text-[#00C896]" />
                  : <Circle size={18} className={`shrink-0 ${i.opcional ? "text-neutral-600" : "text-amber-400"}`} />}
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-medium text-white">
                    {i.titulo}
                    {i.opcional && <span className="rounded-full bg-neutral-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-400">Opcional</span>}
                  </span>
                  <span className="block truncate text-xs text-neutral-500">{i.detalhe}</span>
                </span>
                <ArrowRight size={15} className="shrink-0 text-neutral-600 transition group-hover:translate-x-0.5 group-hover:text-white" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* Atalhos */}
      <div className="grid gap-4 sm:grid-cols-2">
        {[
          { to: "identidade", icone: <Sparkles size={18} />, cor: "#A855F7", titulo: "Identidade", texto: "Nome do app e endereço público da marca." },
          { to: "imagens", icone: <ImageIcon size={18} />, cor: "#3C82FF", titulo: "Imagens", texto: "Logo, ícone na tela do celular e abertura." },
          { to: "cores", icone: <Palette size={18} />, cor: "#EC4899", titulo: "Cores", texto: "Primária, secundária, destaque e legibilidade." },
          { to: "historico", icone: <History size={18} />, cor: "#F59E0B", titulo: "Histórico", texto: ultima ? `Última alteração em ${new Date(ultima.em).toLocaleDateString("pt-BR")}${ultima.autor ? ` por ${ultima.autor}` : ""}.` : "Nenhuma alteração registrada ainda." },
        ].map((a) => (
          <Link key={a.to} to={a.to} className="group relative flex items-start gap-4 overflow-hidden rounded-2xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-5 transition hover:-translate-y-0.5 hover:border-neutral-700">
            <CardGlow accent={a.cor} />
            <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: `${a.cor}1f`, color: a.cor }}>{a.icone}</span>
            <span className="relative min-w-0 flex-1">
              <span className="flex items-center justify-between text-sm font-semibold text-white">{a.titulo} <ArrowRight size={15} className="text-neutral-600 transition group-hover:translate-x-0.5 group-hover:text-white" /></span>
              <span className="mt-1 block text-xs leading-relaxed text-neutral-400">{a.texto}</span>
            </span>
          </Link>
        ))}
      </div>
    </ComPrevia>
  );
};

export default VisaoGeral;
