import React, { useState } from "react";
import { Printer, Receipt } from "lucide-react";
import { Corrida } from "../../../services/corridas.service";

/* Recibo da corrida — só valores gravados no registro (nada recalculado no
   painel). Itens zerados/ausentes não aparecem; o total é o valor cobrado
   gravado (`valorTotal`). "Imprimir" gera um HTML próprio, com todo texto
   escapado, numa janela separada. */

const PAGAMENTO: Record<string, string> = {
  PIX: "Pix", CARTAO_CREDITO: "Cartão de crédito", CARTAO_DEBITO: "Cartão de débito", CARTEIRA_DIGITAL: "Carteira digital", DINHEIRO: "Dinheiro",
};
const PAGAMENTO_STATUS: Record<string, string> = { PENDENTE: "Pendente", APROVADO: "Aprovado", RECUSADO: "Recusado", ESTORNADO: "Estornado" };

const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataHora = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");

export interface ReciboProps {
  corrida: Corrida;
  passageiro?: string | null;
  motorista?: string | null;
  veiculo?: string | null;
  placa?: string | null;
  categoria?: string | null;
  /** Nome exibido no topo do recibo (operação). */
  emissor?: string;
}

interface Item { rotulo: string; valor: number; sinal?: "+" | "-"; info?: string }

const itensDo = (c: Corrida): Item[] => {
  const itens: Item[] = [];
  const base = num(c.tarifaBase);
  const mult = num(c.tarifaDinamicaMultiplicador) ?? 1;
  if (base !== null) itens.push({ rotulo: "Tarifa base", valor: base });
  if (mult !== 1) itens.push({ rotulo: "Tarifa dinâmica", valor: 0, info: `× ${mult.toFixed(2).replace(".", ",")}` });
  if (num(c.tarifaDinamicaValorFixo)) itens.push({ rotulo: "Acréscimo da tarifa dinâmica", valor: Number(c.tarifaDinamicaValorFixo), sinal: "+" });
  if (num(c.taxaEspera)) itens.push({ rotulo: "Taxa de espera", valor: Number(c.taxaEspera), sinal: "+" });
  if (num(c.pedagios)) itens.push({ rotulo: "Pedágios", valor: Number(c.pedagios), sinal: "+" });
  if (num(c.descontoCupom)) itens.push({ rotulo: `Desconto do cupom${c.cupomCodigo ? ` ${c.cupomCodigo}` : ""}`, valor: Number(c.descontoCupom), sinal: "-" });
  if (c.status === "CANCELADA" && num(c.multaCancelamentoValor)) itens.push({ rotulo: "Multa de cancelamento", valor: Number(c.multaCancelamentoValor), sinal: "+" });

  // O registro não guarda separados os componentes por km/tempo/serviços: a
  // diferença entre o total gravado e os itens acima aparece numa linha
  // própria, para a conta do recibo fechar sem inventar a composição.
  const total = num(c.valorTotal);
  if (total !== null && c.status !== "CANCELADA" && itens.some((i) => i.valor)) {
    const soma = itens.reduce((acc, i) => acc + (i.sinal === "-" ? -i.valor : i.valor), 0);
    const diferenca = Number((total - soma).toFixed(2));
    if (Math.abs(diferenca) >= 0.01) {
      itens.splice(1, 0, { rotulo: "Distância, tempo e demais componentes", valor: Math.abs(diferenca), sinal: diferenca > 0 ? "+" : "-" });
    }
  }
  return itens;
};

const situacao = (c: Corrida) =>
  c.status === "FINALIZADA" ? null
  : c.status === "CANCELADA" ? (num(c.multaCancelamentoValor) ? "Corrida cancelada — cobrada apenas a multa" : "Corrida cancelada — sem cobrança")
  : "Corrida não finalizada — valores provisórios";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));

const imprimir = (p: ReciboProps) => {
  const c = p.corrida;
  const total = num(c.valorTotal);
  const aviso = situacao(c);
  const linha = (a: string, b: string, cls = "") => `<div class="l ${cls}"><span>${esc(a)}</span><span>${esc(b)}</span></div>`;
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Recibo #${esc(c.id.slice(0, 8).toUpperCase())}</title>
<style>
  *{box-sizing:border-box} body{font-family:ui-monospace,Menlo,Consolas,monospace;color:#111;margin:0;padding:24px;display:flex;justify-content:center}
  .r{width:340px} h1{font-size:15px;text-align:center;margin:0 0 2px;letter-spacing:.12em} .c{text-align:center;font-size:11px;color:#555}
  .sep{border-top:1px dashed #999;margin:10px 0} .l{display:flex;justify-content:space-between;gap:12px;font-size:12px;padding:2px 0}
  .t{font-size:15px;font-weight:700} .m{color:#555} .av{border:1px solid #c80;background:#fff7e6;color:#850;font-size:11px;padding:6px;margin:8px 0;text-align:center}
  .end{font-size:11px;margin:3px 0} @media print{body{padding:0}}
</style></head><body><div class="r">
  <h1>RECIBO DA CORRIDA</h1>
  ${p.emissor ? `<div class="c">${esc(p.emissor)}</div>` : ""}
  <div class="c">#${esc(c.id.slice(0, 8).toUpperCase())} · ${esc(dataHora(c.finalizadoAt ?? c.canceladoAt ?? c.createdAt))}</div>
  ${aviso ? `<div class="av">${esc(aviso)}</div>` : ""}
  <div class="sep"></div>
  <div class="end"><b>De:</b> ${esc(c.origemEndereco)}</div>
  ${(c.paradas ?? []).map((s, i) => `<div class="end"><b>Parada ${i + 1}:</b> ${esc(s.endereco)}</div>`).join("")}
  <div class="end"><b>Para:</b> ${esc(c.destinoEndereco)}</div>
  ${linha("Distância", num(c.distanciaKm) !== null ? `${Number(c.distanciaKm).toFixed(1)} km` : "—", "m")}
  ${linha("Duração", c.duracaoMinutos != null ? `${c.duracaoMinutos} min` : "—", "m")}
  ${p.categoria ? linha("Categoria", p.categoria, "m") : ""}
  <div class="sep"></div>
  ${itensDo(c).map((i) => linha(i.rotulo, i.info ?? `${i.sinal === "-" ? "- " : ""}${brl(i.valor)}`)).join("")}
  <div class="sep"></div>
  ${linha("TOTAL", total !== null ? brl(total) : "—", "t")}
  ${linha("Pagamento", `${c.pagamentoMetodo ? PAGAMENTO[c.pagamentoMetodo] ?? c.pagamentoMetodo : "—"} · ${PAGAMENTO_STATUS[c.pagamentoStatus] ?? c.pagamentoStatus}`, "m")}
  <div class="sep"></div>
  ${p.passageiro ? linha("Passageiro", p.passageiro, "m") : ""}
  ${p.motorista ? linha("Motorista", p.motorista, "m") : ""}
  ${p.veiculo ? linha("Veículo", `${p.veiculo}${p.placa ? ` · ${p.placa}` : ""}`, "m") : ""}
  <div class="sep"></div>
  <div class="c">Comprovante gerado pelo painel — não substitui documento fiscal.</div>
</div></body></html>`;
  const janela = window.open("", "_blank", "width=420,height=720");
  if (!janela) return false;
  janela.document.open();
  janela.document.write(html);
  janela.document.close();
  janela.focus();
  janela.print();
  return true;
};

export const ReciboCorrida: React.FC<ReciboProps> = (props) => {
  const { corrida: c } = props;
  const [popupBloqueado, setPopupBloqueado] = useState(false);
  const itens = itensDo(c);
  const total = num(c.valorTotal);
  const aviso = situacao(c);

  return (
    <section className="relative flex flex-col">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.12em] text-neutral-300">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#00C896]/15 text-[#00C896]"><Receipt size={14} /></span>
          Recibo
        </h2>
        <button
          type="button"
          onClick={() => setPopupBloqueado(!imprimir(props))}
          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:border-[#00C896]/60 hover:text-white"
        >
          <Printer size={13} /> Imprimir
        </button>
      </div>

      {popupBloqueado && <p className="mb-3 rounded-lg border border-amber-800/40 bg-amber-950/20 p-2 text-xs text-amber-300">O navegador bloqueou a janela de impressão. Permita pop-ups para este site e tente de novo.</p>}

      {/* Papel do recibo: borda serrilhada em cima e embaixo */}
      <div className="relative mx-auto w-full max-w-sm flex-1 drop-shadow-[0_18px_30px_rgba(0,0,0,0.45)] transition-transform duration-300 hover:-translate-y-0.5">
        <div className="h-2.5 w-full bg-[radial-gradient(circle_at_6px_0,transparent_6px,#FAFAF7_6.5px)] bg-[length:12px_10px] bg-repeat-x" aria-hidden="true" />
        <div className="bg-[#FAFAF7] px-5 pb-4 pt-2 font-mono text-[12px] text-neutral-800">
          <p className="text-center text-[13px] font-bold tracking-[0.18em] text-neutral-900">RECIBO DA CORRIDA</p>
          {props.emissor && <p className="text-center text-[11px] text-neutral-500">{props.emissor}</p>}
          <p className="text-center text-[11px] text-neutral-500">#{c.id.slice(0, 8).toUpperCase()} · {dataHora(c.finalizadoAt ?? c.canceladoAt ?? c.createdAt)}</p>
          {aviso && <p className="mt-2 border border-amber-500/60 bg-amber-50 px-2 py-1 text-center text-[11px] text-amber-800">{aviso}</p>}

          <div className="my-2.5 border-t border-dashed border-neutral-400" />
          <p className="break-words"><b>De:</b> {c.origemEndereco}</p>
          {(c.paradas ?? []).map((p, i) => <p key={i} className="break-words"><b>Parada {i + 1}:</b> {p.endereco}</p>)}
          <p className="break-words"><b>Para:</b> {c.destinoEndereco}</p>
          <div className="mt-1 flex justify-between text-neutral-500"><span>Distância</span><span>{num(c.distanciaKm) !== null ? `${Number(c.distanciaKm).toFixed(1)} km` : "—"}</span></div>
          <div className="flex justify-between text-neutral-500"><span>Duração</span><span>{c.duracaoMinutos != null ? `${c.duracaoMinutos} min` : "—"}</span></div>
          {props.categoria && <div className="flex justify-between text-neutral-500"><span>Categoria</span><span>{props.categoria}</span></div>}

          <div className="my-2.5 border-t border-dashed border-neutral-400" />
          {itens.length === 0 ? (
            <p className="text-center text-neutral-500">Sem itens de cobrança registrados.</p>
          ) : itens.map((i) => (
            <div key={i.rotulo} className="flex justify-between gap-3 py-0.5">
              <span className="text-neutral-600">{i.rotulo}</span>
              <span className={`tabular-nums ${i.sinal === "-" ? "text-rose-700" : ""}`}>{i.info ?? `${i.sinal === "-" ? "- " : ""}${brl(i.valor)}`}</span>
            </div>
          ))}

          <div className="my-2.5 border-t border-dashed border-neutral-400" />
          <div className="flex justify-between text-[15px] font-bold text-neutral-900"><span>TOTAL</span><span className="tabular-nums">{total !== null ? brl(total) : "—"}</span></div>
          <div className="mt-1 flex justify-between text-neutral-500">
            <span>{c.pagamentoMetodo ? PAGAMENTO[c.pagamentoMetodo] ?? c.pagamentoMetodo : "Pagamento não informado"}</span>
            <span>{PAGAMENTO_STATUS[c.pagamentoStatus] ?? c.pagamentoStatus}</span>
          </div>

          {(props.passageiro || props.motorista || props.veiculo) && <div className="my-2.5 border-t border-dashed border-neutral-400" />}
          {props.passageiro && <div className="flex justify-between gap-3"><span className="text-neutral-500">Passageiro</span><span className="truncate">{props.passageiro}</span></div>}
          {props.motorista && <div className="flex justify-between gap-3"><span className="text-neutral-500">Motorista</span><span className="truncate">{props.motorista}</span></div>}
          {props.veiculo && <div className="flex justify-between gap-3"><span className="text-neutral-500">Veículo</span><span className="truncate">{props.veiculo}{props.placa ? ` · ${props.placa}` : ""}</span></div>}

          <div className="my-2.5 border-t border-dashed border-neutral-400" />
          <p className="text-center text-[10px] text-neutral-500">Comprovante gerado pelo painel — não substitui documento fiscal.</p>
        </div>
        <div className="h-2.5 w-full rotate-180 bg-[radial-gradient(circle_at_6px_0,transparent_6px,#FAFAF7_6.5px)] bg-[length:12px_10px] bg-repeat-x" aria-hidden="true" />
      </div>

      {/* Divisão (uso interno — não vai no recibo impresso) */}
      <div className="mt-4 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2 text-sm">
        <p className="pb-1 text-[11px] uppercase tracking-[0.12em] text-neutral-500">Divisão do valor · uso interno</p>
        <div className="flex justify-between py-0.5 text-neutral-300"><span className="text-neutral-400">Motorista</span><span className="tabular-nums">{num(c.valorMotorista) !== null ? brl(Number(c.valorMotorista)) : "—"}</span></div>
        <div className="flex justify-between py-0.5 text-neutral-300"><span className="text-neutral-400">Comissão da plataforma</span><span className="tabular-nums">{num(c.comissaoPlataforma) !== null ? brl(Number(c.comissaoPlataforma)) : "—"}</span></div>
      </div>
    </section>
  );
};
