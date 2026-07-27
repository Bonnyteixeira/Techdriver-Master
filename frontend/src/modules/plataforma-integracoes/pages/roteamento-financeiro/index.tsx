import React, { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import {
  gatewaysService, roteamentoFinanceiroService, Gateway, RoteamentoFinanceiro,
} from "../../../../services/payment-providers.service";
import { PlataformaPageHeader, PlataformaTopNav, SectionCard } from "../../components/shared";

const OPERACOES: { key: keyof RoteamentoFinanceiro; label: string }[] = [
  { key: "cobrancaFranquias", label: "Cobrança de Franquias" },
  { key: "assinaturasMotoristas", label: "Assinaturas de Motoristas" },
  { key: "pix", label: "PIX" },
  { key: "cartaoCredito", label: "Cartão de Crédito" },
  { key: "parcelamento", label: "Parcelamento" },
  { key: "boleto", label: "Boleto" },
  { key: "diarias", label: "Diárias" },
  { key: "pagamentosFuturos", label: "Pagamentos Futuros" },
];

// Mesmo componente reaproveitado em Plataforma & Integrações (Matriz,
// tenantId omitido = roteamento default global) e no wizard de cadastro de
// franquia (tenantId = franquia sendo criada/editada) — RN oficial: nunca uma
// estrutura pra Matriz e outra pra franquia.
const RoteamentoFinanceiroPage: React.FC<{ tenantId?: string; embedded?: boolean }> = ({ tenantId, embedded }) => {
  const [gateways, setGateways] = useState<Gateway[]>([]);
  const [roteamento, setRoteamento] = useState<RoteamentoFinanceiro | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    gatewaysService.list(tenantId).then(setGateways);
    roteamentoFinanceiroService.get(tenantId).then(setRoteamento);
  }, [tenantId]);

  const salvar = async () => {
    if (!roteamento) return;
    setSalvando(true);
    const novo = await roteamentoFinanceiroService.update(roteamento, tenantId);
    setRoteamento(novo);
    setSalvando(false);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2500);
  };

  const conteudo = !roteamento ? (
    <p className="py-10 text-center text-neutral-500">Carregando...</p>
  ) : (
    <>
      {gateways.length === 0 && (
        <div className="rounded-lg border border-amber-800/40 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-300">
          Nenhum gateway cadastrado ainda — cadastre pelo menos um em Gateways de Pagamento antes de configurar o roteamento.
        </div>
      )}

      <SectionCard title="Roteamento por Operação" description="Decide qual gateway processa cada operação financeira — nunca um gateway fixo por tenant.">
        <div className="grid gap-4 sm:grid-cols-2">
          {OPERACOES.map((op) => (
            <div key={op.key}>
              <label className="mb-1.5 block text-sm font-medium text-neutral-400">{op.label}</label>
              <Select value={roteamento[op.key] ?? "NENHUM"} onValueChange={(v) => setRoteamento({ ...roteamento, [op.key]: v === "NENHUM" ? null : v })}>
                <SelectTrigger><SelectValue placeholder="Selecionar Gateway" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="NENHUM">Nenhum gateway selecionado</SelectItem>
                  {gateways.map((g) => <SelectItem key={g.id} value={g.id}>{g.nome} ({g.fornecedor})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
      </SectionCard>

      <div className="flex items-center gap-3">
        <button onClick={() => void salvar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar Roteamento"}</button>
        {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={16} /> Roteamento salvo.</span>}
      </div>
    </>
  );

  if (embedded) return <div className="space-y-4">{conteudo}</div>;

  return (
    <div className="space-y-4 p-6 text-white">
      <PlataformaPageHeader title="Roteamento Financeiro" subtitle="Define qual gateway será utilizado para cada operação financeira da plataforma." />
      <PlataformaTopNav />
      {conteudo}
    </div>
  );
};

export default RoteamentoFinanceiroPage;
