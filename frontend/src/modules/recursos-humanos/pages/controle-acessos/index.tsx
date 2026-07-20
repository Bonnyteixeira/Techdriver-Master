import React, { useEffect, useMemo, useState } from "react";
import { Wifi, WifiOff, Lock, History, Monitor } from "lucide-react";
import { funcionariosService, Funcionario, gerarSessoesAcesso, SessaoAcesso } from "../../../../services/recursos-humanos-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDateTime } from "../../../../lib/utils";
import { RHPageHeader, RHTopNav, SectionCard, StatTile } from "../../components/shared";

const STATUS_CFG: Record<SessaoAcesso["status"], { label: string; cls: string }> = {
  ONLINE: { label: "Online", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  OFFLINE: { label: "Offline", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
  BLOQUEADO: { label: "Bloqueado", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};

function isHoje(iso: string): boolean {
  const d = new Date(iso), h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth() && d.getDate() === h.getDate();
}

const ControleAcessos: React.FC = () => {
  const rede = useRedeVisao();
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    funcionariosService.list(rede.tenantId).then(setFuncionarios).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const nomeTenant = useMemo(() => new Map(rede.tenants.map((t) => [t.id, t.name])), [rede.tenants]);

  const sessoes = useMemo(() => gerarSessoesAcesso(funcionarios).sort((a, b) => new Date(b.dataHora).getTime() - new Date(a.dataHora).getTime()), [funcionarios]);

  const online = sessoes.filter((s) => s.status === "ONLINE").length;
  const offline = sessoes.filter((s) => s.status === "OFFLINE").length;
  const bloqueados = sessoes.filter((s) => s.status === "BLOQUEADO").length;
  const ultimosAcessos = sessoes.filter((s) => isHoje(s.dataHora)).length;

  return (
    <div className="space-y-4 p-6 text-white">
      <RHPageHeader title="Controle de Acessos" subtitle="Monitoramento em tempo real dos acessos à plataforma." />
      <RHTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<Wifi size={18} />} label="Online" value={loading ? "—" : online} accent="text-emerald-400" />
        <StatTile icon={<WifiOff size={18} />} label="Offline" value={loading ? "—" : offline} accent="text-neutral-400" />
        <StatTile icon={<Lock size={18} />} label="Bloqueados" value={loading ? "—" : bloqueados} accent="text-red-400" />
        <StatTile icon={<History size={18} />} label="Últimos Acessos (hoje)" value={loading ? "—" : ultimosAcessos} accent="text-[#3C82FF]" />
      </div>

      <SectionCard title="Sessões de Acesso">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Usuário</th>
                <th className="px-4 py-2.5">Franquia</th>
                <th className="px-4 py-2.5">IP</th>
                <th className="px-4 py-2.5">Data / Hora</th>
                <th className="px-4 py-2.5">Dispositivo</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-neutral-500">Carregando...</td></tr>
              ) : sessoes.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-neutral-400">Nenhum usuário com acesso ao sistema.</td></tr>
              ) : sessoes.map((s) => (
                <tr key={s.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 font-semibold text-white">{s.funcionarioNome}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{nomeTenant.get(s.tenantId) ?? "—"}</td>
                  <td className="px-4 py-2.5 font-mono text-xs text-neutral-400">{s.ip}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{fmtDateTime(s.dataHora)}</td>
                  <td className="px-4 py-2.5 text-neutral-400"><span className="flex items-center gap-1.5"><Monitor size={12} /> {s.dispositivo}</span></td>
                  <td className="px-4 py-2.5"><span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CFG[s.status].cls}`}>{STATUS_CFG[s.status].label}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

export default ControleAcessos;
