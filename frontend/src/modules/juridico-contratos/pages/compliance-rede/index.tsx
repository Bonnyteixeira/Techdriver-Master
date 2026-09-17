import React, { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import {
  contratosService, Contrato, licencasService, Licenca, autorizacoesService, Autorizacao,
  calcularStatusVencimento, StatusVencimento,
} from "../../../../services/juridico-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { JuridicoPageHeader, JuridicoTopNav, SectionCard, SituacaoComplianceBadge, situacaoDeStatus, exportarCsv, useJanelaVencimentoDias } from "../../components/shared";

const ComplianceRede: React.FC = () => {
  const rede = useRedeVisao();
  const janela = useJanelaVencimentoDias(rede.tenantId);
  const [contratos, setContratos] = useState<Contrato[]>([]);
  const [licencas, setLicencas] = useState<Licenca[]>([]);
  const [autorizacoes, setAutorizacoes] = useState<Autorizacao[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      contratosService.list(rede.tenantId),
      licencasService.list(rede.tenantId),
      autorizacoesService.list(rede.tenantId),
    ]).then(([c, l, a]) => { setContratos(c); setLicencas(l); setAutorizacoes(a); }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const tenantsAlvo = useMemo(() => {
    if (rede.isMaster && !rede.tenantId) return rede.tenants;
    if (rede.isMaster && rede.tenantId) return rede.tenants.filter((t) => t.id === rede.tenantId);
    return rede.tenantId ? [{ id: rede.tenantId, name: "Minha Franquia" } as { id: string; name: string }] : [];
  }, [rede.isMaster, rede.tenantId, rede.tenants]);

  const linhas = useMemo(() => tenantsAlvo.map((t) => {
    const cContratos = contratos.filter((c) => c.tenantId === t.id);
    const cLicencas = licencas.filter((l) => l.tenantId === t.id);
    const cAutorizacoes = autorizacoes.filter((a) => a.tenantId === t.id);
    const statusList: StatusVencimento[] = [
      ...cContratos.map((c) => calcularStatusVencimento(c.dataFinal, janela)),
      ...cLicencas.map((l) => calcularStatusVencimento(l.dataValidade, janela)),
      ...cAutorizacoes.map((a) => calcularStatusVencimento(a.validade, janela)),
    ];
    return {
      tenantId: t.id, nome: t.name,
      contratos: cContratos.length, licencas: cLicencas.length, autorizacoes: cAutorizacoes.length,
      vencendo: statusList.filter((s) => s === "VENCENDO").length,
      vencidos: statusList.filter((s) => s === "VENCIDO").length,
      situacao: situacaoDeStatus(statusList),
    };
  }), [tenantsAlvo, contratos, licencas, autorizacoes, janela]);

  const exportar = () => {
    const header = ["Franquia", "Contratos", "Licenças", "Autorizações", "Vencendo", "Vencidos", "Situação"];
    const rows = linhas.map((l) => [l.nome, l.contratos, l.licencas, l.autorizacoes, l.vencendo, l.vencidos, l.situacao]);
    exportarCsv("compliance-rede-juridico", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <JuridicoPageHeader
        title="Compliance da Rede"
        subtitle="Situação jurídica consolidada de cada franquia da rede."
        actions={<button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
      />
      <JuridicoTopNav />
      <RedeVisaoBar />

      <SectionCard title="Situação por Franquia" className="!p-0">
        <div className="overflow-x-auto rounded-xl">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-3">Franquia</th><th className="px-4 py-3">Contratos</th><th className="px-4 py-3">Licenças</th>
                <th className="px-4 py-3">Autorizações</th><th className="px-4 py-3">Vencendo</th><th className="px-4 py-3">Vencidos</th><th className="px-4 py-3">Situação</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : linhas.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhuma franquia encontrada.</td></tr>
              ) : linhas.map((l) => (
                <tr key={l.tenantId} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{l.nome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{l.contratos}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{l.licencas}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{l.autorizacoes}</td>
                  <td className="px-4 py-2.5 align-middle text-amber-400">{l.vencendo}</td>
                  <td className="px-4 py-2.5 align-middle text-red-400">{l.vencidos}</td>
                  <td className="px-4 py-2.5 align-middle"><SituacaoComplianceBadge situacao={l.situacao} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

export default ComplianceRede;
