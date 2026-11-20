import React, { useState } from "react";
import { CheckCircle2, Trash2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import {
  gatewaysService, roteamentoFinanceiroService, Gateway, RegraRoteamento,
  ContextoNegocio, MetodoPagamento, CONTEXTOS_NEGOCIO, METODOS_PAGAMENTO, metodosDoContexto,
} from "../../../../services/payment-providers.service";
import { PlataformaPageHeader, PlataformaTopNav, SectionCard } from "../../components/shared";
import { useCarregamento } from "../../../../hooks/useCarregamento";
import { usePlataformaAcesso } from "../../../../hooks/useVisibilidadeModulos";

const CONTEXTO_LABEL = Object.fromEntries(CONTEXTOS_NEGOCIO.map((c) => [c.value, c.label])) as Record<ContextoNegocio, string>;
const METODO_LABEL = Object.fromEntries(METODOS_PAGAMENTO.map((m) => [m.value, m.label])) as Record<MetodoPagamento, string>;

// Mesmo componente reaproveitado em Plataforma & Integrações (Matriz,
// tenantId omitido = roteamento default global) e no wizard de cadastro de
// franquia (tenantId = franquia sendo criada/editada) — RN oficial: nunca uma
// estrutura pra Matriz e outra pra franquia. Herança Matriz → Franquia:
// franquia sem regra própria pro contexto+método usa a regra padrão da
// Matriz (PaymentRouterService resolve isso no backend).
const RoteamentoFinanceiroPage: React.FC<{ tenantId?: string; embedded?: boolean }> = ({ tenantId, embedded }) => {
  const ehFranquia = !usePlataformaAcesso().todas; // franquia logada: o backend já escopa nela
  const [gateways, setGateways] = useState<Gateway[]>([]);
  const [regras, setRegras] = useState<RegraRoteamento[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  const [contexto, setContexto] = useState<ContextoNegocio>("CORRIDA");
  const [metodo, setMetodo] = useState<MetodoPagamento>("PIX");
  const [prioridade1, setPrioridade1] = useState<string>("NENHUM");
  const [prioridade2, setPrioridade2] = useState<string>("NENHUM");
  const [prioridade3, setPrioridade3] = useState<string>("NENHUM");
  const [prioridade4, setPrioridade4] = useState<string>("NENHUM");

  const { loading, recarregar: carregar } = useCarregamento(() => {
    return Promise.all([gatewaysService.list(tenantId), roteamentoFinanceiroService.list(tenantId)])
      .then(([g, r]) => { setGateways(g); setRegras(r); });
  }, [tenantId]);

  const nomeGateway = (id: string | null) => gateways.find((g) => g.id === id)?.nome ?? null;

  const salvar = async () => {
    setSalvando(true);
    await roteamentoFinanceiroService.upsert({
      contexto,
      metodoPagamento: metodo,
      gatewayPrioridade1: prioridade1 === "NENHUM" ? null : prioridade1,
      gatewayPrioridade2: prioridade2 === "NENHUM" ? null : prioridade2,
      gatewayPrioridade3: prioridade3 === "NENHUM" ? null : prioridade3,
      gatewayPrioridade4: prioridade4 === "NENHUM" ? null : prioridade4,
    }, tenantId);
    carregar();
    setSalvando(false);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2500);
  };

  const remover = async (id: string) => {
    await roteamentoFinanceiroService.remove(id);
    carregar();
  };

  const editar = (regra: RegraRoteamento) => {
    setContexto(regra.contexto);
    setMetodo(regra.metodoPagamento);
    setPrioridade1(regra.gatewayPrioridade1 ?? "NENHUM");
    setPrioridade2(regra.gatewayPrioridade2 ?? "NENHUM");
    setPrioridade3(regra.gatewayPrioridade3 ?? "NENHUM");
    setPrioridade4(regra.gatewayPrioridade4 ?? "NENHUM");
  };

  const seletorPrioridade = (label: string, valor: string, onChange: (v: string) => void) => (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-neutral-400">{label}</label>
      <Select value={valor} onValueChange={onChange}>
        <SelectTrigger><SelectValue placeholder="Selecionar Gateway" /></SelectTrigger>
        <SelectContent>
          <SelectItem value="NENHUM">Nenhum</SelectItem>
          {gateways.map((g) => <SelectItem key={g.id} value={g.id}>{g.nome} ({g.fornecedor})</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );

  const conteudo = loading ? (
    <p className="py-10 text-center text-neutral-500">Carregando...</p>
  ) : (
    <>
      {gateways.length === 0 && (
        <div className="rounded-lg border border-amber-800/40 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-300">
          Nenhum gateway cadastrado ainda — cadastre pelo menos um em Gateways de Pagamento antes de configurar o roteamento.
        </div>
      )}

      <SectionCard title="Nova Regra de Roteamento" description="Define, por contexto de negócio e método de pagamento, qual gateway processa a cobrança — com até 4 níveis de failover automático.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-neutral-400">Contexto</label>
            <Select value={contexto} onValueChange={(v) => {
              const c = v as ContextoNegocio;
              setContexto(c);
              // CAP-13 — método fora do contexto (ex.: boleto na corrida) nem aparece.
              const metodos = metodosDoContexto(c);
              if (!metodos.some((m) => m.value === metodo)) setMetodo(metodos[0].value);
            }}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {CONTEXTOS_NEGOCIO.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-neutral-400">Método</label>
            <Select value={metodo} onValueChange={(v) => setMetodo(v as MetodoPagamento)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {metodosDoContexto(contexto).map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {seletorPrioridade("Prioridade 1", prioridade1, setPrioridade1)}
          {seletorPrioridade("Prioridade 2 (backup)", prioridade2, setPrioridade2)}
          {seletorPrioridade("Prioridade 3 (backup)", prioridade3, setPrioridade3)}
          {seletorPrioridade("Prioridade 4 (backup)", prioridade4, setPrioridade4)}
        </div>
        <div className="mt-4 flex items-center gap-3">
          <button onClick={() => void salvar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar Regra"}</button>
          {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={16} /> Regra salva.</span>}
        </div>
      </SectionCard>

      <SectionCard title="Regras Configuradas" description={tenantId || ehFranquia ? "Regras desta franquia — sobrescrevem o padrão da Matriz só pro contexto+método configurado aqui." : "Regras padrão da Matriz — valem pra toda a rede, exceto onde uma franquia configurar a própria."}>
        {regras.length === 0 ? (
          <p className="py-6 text-center text-sm text-neutral-500">Nenhuma regra configurada ainda.</p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-neutral-800">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-neutral-900 text-xs uppercase tracking-[0.1em] text-neutral-500">
                <tr>
                  <th className="px-4 py-2.5">Contexto</th>
                  <th className="px-4 py-2.5">Método</th>
                  <th className="px-4 py-2.5">Cadeia de Prioridade</th>
                  <th className="px-4 py-2.5"></th>
                </tr>
              </thead>
              <tbody>
                {regras.map((r) => (
                  <tr key={r.id} className="cursor-pointer border-t border-neutral-800 hover:bg-neutral-900/60" onClick={() => editar(r)}>
                    <td className="px-4 py-2.5 text-white">{CONTEXTO_LABEL[r.contexto] ?? r.contexto}</td>
                    <td className="px-4 py-2.5 text-neutral-300">{METODO_LABEL[r.metodoPagamento] ?? r.metodoPagamento}</td>
                    <td className="px-4 py-2.5 text-neutral-300">
                      {[r.gatewayPrioridade1, r.gatewayPrioridade2, r.gatewayPrioridade3, r.gatewayPrioridade4]
                        .filter(Boolean)
                        .map((id, i) => `${i + 1}. ${nomeGateway(id) ?? "—"}`)
                        .join("  →  ") || "—"}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button onClick={(e) => { e.stopPropagation(); void remover(r.id); }} className="text-neutral-500 hover:text-red-400"><Trash2 size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </>
  );

  if (embedded) return <div className="space-y-4">{conteudo}</div>;

  return (
    <div className="space-y-4 p-6 text-white">
      <PlataformaPageHeader title="Roteamento Financeiro" subtitle="Payment Routing Engine — define qual gateway processa cada contexto de negócio e método de pagamento, com failover automático." />
      <PlataformaTopNav />
      {conteudo}
    </div>
  );
};

export default RoteamentoFinanceiroPage;
