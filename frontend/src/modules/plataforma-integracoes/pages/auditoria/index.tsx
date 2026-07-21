import React, { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { auditoriaPlataformaService, LogAuditoria } from "../../../../services/plataforma-integracoes-mock.service";
import { fmtDate } from "../../../../lib/utils";
import { PlataformaPageHeader, PlataformaTopNav, SectionCard } from "../../components/shared";

const Auditoria: React.FC = () => {
  const [logs, setLogs] = useState<LogAuditoria[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { auditoriaPlataformaService.list().then(setLogs).finally(() => setLoading(false)); }, []);

  return (
    <div className="space-y-4 p-6 text-white">
      <PlataformaPageHeader title="Auditoria" subtitle="Registro completo de alterações críticas no módulo Plataforma & Integrações." />
      <PlataformaTopNav />

      <SectionCard title="Alterações Registradas" className="!p-0">
        <div className="overflow-x-auto rounded-xl">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr><th className="px-4 py-3">Usuário</th><th className="px-4 py-3">Ação</th><th className="px-4 py-3">Módulo</th><th className="px-4 py-3">Data</th><th className="px-4 py-3">Hora</th><th className="px-4 py-3">IP</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-neutral-400">
                    <div className="flex flex-col items-center gap-2">
                      <ShieldCheck size={28} className="text-neutral-600" />
                      Nenhuma alteração crítica registrada ainda.
                    </div>
                  </td>
                </tr>
              ) : logs.map((l) => (
                <tr key={l.id} className="border-b border-neutral-800 hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 font-semibold text-white">{l.usuario}</td>
                  <td className="px-4 py-2.5 text-neutral-300">{l.acao}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{l.modulo}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{fmtDate(l.dataHoraIso)}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{new Date(l.dataHoraIso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</td>
                  <td className="px-4 py-2.5 text-neutral-600">{l.ip}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

export default Auditoria;
