import React, { useEffect, useMemo, useState } from "react";
import { Download, FileClock, FileX, ShieldAlert, ShieldX, PenLine } from "lucide-react";
import {
  contratosService, Contrato, licencasService, Licenca, autorizacoesService, Autorizacao,
  assinaturasService, Assinatura, calcularStatusVencimento,
} from "../../../../services/juridico-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDate } from "../../../../lib/utils";
import { JuridicoPageHeader, JuridicoTopNav, SectionCard, StatTile, StatusVencimentoBadge, exportarCsv, useJanelaVencimentoDias } from "../../components/shared";

interface Pendencia { origem: string; titulo: string; vencimento: string; status: "VENCENDO" | "VENCIDO"; }

const Pendencias: React.FC = () => {
  const rede = useRedeVisao();
  const janela = useJanelaVencimentoDias(rede.tenantId);
  const [contratos, setContratos] = useState<Contrato[]>([]);
  const [licencas, setLicencas] = useState<Licenca[]>([]);
  const [autorizacoes, setAutorizacoes] = useState<Autorizacao[]>([]);
  const [assinaturas, setAssinaturas] = useState<Assinatura[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      contratosService.list(rede.tenantId), licencasService.list(rede.tenantId),
      autorizacoesService.list(rede.tenantId), assinaturasService.list(rede.tenantId),
    ]).then(([c, l, a, s]) => { setContratos(c); setLicencas(l); setAutorizacoes(a); setAssinaturas(s); }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const pendencias = useMemo<Pendencia[]>(() => {
    const lista: Pendencia[] = [];
    contratos.forEach((c) => {
      const status = calcularStatusVencimento(c.dataFinal, janela);
      if (status === "VENCENDO" || status === "VENCIDO") lista.push({ origem: "Contrato", titulo: c.titulo, vencimento: c.dataFinal, status });
    });
    licencas.forEach((l) => {
      const status = calcularStatusVencimento(l.dataValidade, janela);
      if (status === "VENCENDO" || status === "VENCIDO") lista.push({ origem: "Licença", titulo: l.nome, vencimento: l.dataValidade, status });
    });
    autorizacoes.forEach((a) => {
      const status = calcularStatusVencimento(a.validade, janela);
      if (status === "VENCENDO" || status === "VENCIDO") lista.push({ origem: "Autorização", titulo: a.nome, vencimento: a.validade, status });
    });
    return lista.sort((a, b) => new Date(a.vencimento).getTime() - new Date(b.vencimento).getTime());
  }, [contratos, licencas, autorizacoes, janela]);

  const vencendo = pendencias.filter((p) => p.status === "VENCENDO").length;
  const vencidos = pendencias.filter((p) => p.status === "VENCIDO").length;
  const assinaturasPendentes = assinaturas.filter((a) => a.status === "AGUARDANDO").length;

  const exportar = () => {
    const header = ["Origem", "Título", "Vencimento", "Status"];
    const rows = pendencias.map((p) => [p.origem, p.titulo, fmtDate(p.vencimento), p.status]);
    exportarCsv("pendencias-juridico", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <JuridicoPageHeader
        title="Pendências Jurídicas"
        subtitle="Tudo o que está vencendo, vencido ou aguardando ação em um único painel."
        actions={<button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
      />
      <JuridicoTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatTile icon={<FileClock size={18} />} label="Contratos/Licenças Vencendo" value={loading ? "—" : vencendo} accent="text-amber-400" />
        <StatTile icon={<FileX size={18} />} label="Contratos/Licenças Vencidos" value={loading ? "—" : vencidos} accent="text-red-400" />
        <StatTile icon={<PenLine size={18} />} label="Assinaturas Pendentes" value={loading ? "—" : assinaturasPendentes} accent="text-sky-400" />
      </div>

      <SectionCard title="Consolidado de Pendências" className="!p-0">
        <div className="overflow-x-auto rounded-xl">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr><th className="px-4 py-3">Origem</th><th className="px-4 py-3">Título</th><th className="px-4 py-3">Vencimento</th><th className="px-4 py-3">Status</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : pendencias.length === 0 ? (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-neutral-400">Nenhuma pendência no momento.</td></tr>
              ) : pendencias.map((p, i) => (
                <tr key={i} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle text-neutral-400">
                    <span className="inline-flex items-center gap-1.5">
                      {p.origem === "Contrato" && <FileClock size={13} />}
                      {p.origem === "Licença" && <ShieldAlert size={13} />}
                      {p.origem === "Autorização" && <ShieldX size={13} />}
                      {p.origem}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{p.titulo}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDate(p.vencimento)}</td>
                  <td className="px-4 py-2.5 align-middle"><StatusVencimentoBadge status={p.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

export default Pendencias;
