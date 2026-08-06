import React, { useEffect, useMemo, useState } from "react";
import { XCircle } from "lucide-react";
import { listarCorridas, Corrida, CancelamentoMotivo } from "../../../../services/corridas.service";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { CorridasPageHeader, CorridasTopNav } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";

const MOTIVO_LABEL: Record<CancelamentoMotivo, string> = {
  PASSAGEIRO_CANCELOU: "Cancelamento do Passageiro",
  MOTORISTA_CANCELOU: "Cancelamento do Motorista",
  TEMPO_ESGOTADO: "Passageiro Não Compareceu",
  MOTORISTA_NAO_ENCONTRADO: "Motorista Não Compareceu",
  PROBLEMA_TECNICO: "Falha Operacional",
  // Estado 05 (Aguardando Passageiro) — motorista esperou o tempo configurado
  // e cancelou pelo app; distinto de TEMPO_ESGOTADO (oferta expirada antes do aceite).
  PASSAGEIRO_AUSENTE: "Passageiro Ausente no Embarque",
};

const QUEM_CANCELOU: Record<CancelamentoMotivo, string> = {
  PASSAGEIRO_CANCELOU: "Passageiro",
  MOTORISTA_CANCELOU: "Motorista",
  TEMPO_ESGOTADO: "Sistema",
  MOTORISTA_NAO_ENCONTRADO: "Sistema",
  PROBLEMA_TECNICO: "Sistema",
  PASSAGEIRO_AUSENTE: "Motorista",
};

const CorridasCanceladas: React.FC = () => {
  const rede = useRedeVisao();
  const [canceladas, setCanceladas] = useState<Corrida[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [loading, setLoading] = useState(true);

  const [buscaPassageiro, setBuscaPassageiro] = useState("");
  const [buscaMotorista, setBuscaMotorista] = useState("");
  const [motivoFiltro, setMotivoFiltro] = useState<CancelamentoMotivo | "TODOS">("TODOS");
  const [periodo, setPeriodo] = useState<"Todos" | "Hoje" | "7 Dias" | "30 Dias">("Todos");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      listarCorridas({ tenantId: rede.tenantId, status: "CANCELADA", limit: 200 }),
      listarMotoristas({ tenantId: rede.tenantId, limit: 200 }),
      listarPassageiros({ tenantId: rede.tenantId, limit: 200 }),
    ]).then(([c, m, p]) => { setCanceladas(c.data); setMotoristas(m.data); setPassageiros(p.data); }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const motoristaPorId = useMemo(() => new Map(motoristas.map((m) => [m.id, m])), [motoristas]);
  const passageiroPorId = useMemo(() => new Map(passageiros.map((p) => [p.id, p])), [passageiros]);

  const filtradas = useMemo(() => {
    const agora = new Date();
    return canceladas.filter((c) => {
      const passageiro = passageiroPorId.get(c.passageiroId);
      const motorista = c.motoristaId ? motoristaPorId.get(c.motoristaId) : null;
      if (buscaPassageiro && !(passageiro?.name ?? "").toLowerCase().includes(buscaPassageiro.toLowerCase())) return false;
      if (buscaMotorista && !(motorista?.name ?? "").toLowerCase().includes(buscaMotorista.toLowerCase())) return false;
      if (motivoFiltro !== "TODOS" && c.cancelamentoMotivo !== motivoFiltro) return false;
      if (periodo !== "Todos") {
        const dias = periodo === "Hoje" ? 1 : periodo === "7 Dias" ? 7 : 30;
        const limite = new Date(agora); limite.setDate(agora.getDate() - dias);
        if (new Date(c.canceladoAt ?? c.updatedAt) < limite) return false;
      }
      return true;
    });
  }, [canceladas, buscaPassageiro, buscaMotorista, motivoFiltro, periodo, passageiroPorId, motoristaPorId]);

  return (
    <div className="space-y-4 p-6 text-white">
      <CorridasPageHeader title="Corridas Canceladas" subtitle="Central de auditoria de cancelamentos." back />
      <CorridasTopNav />
      <RedeVisaoBar />

      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="w-full space-y-1.5 sm:w-48">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Passageiro</label>
            <input value={buscaPassageiro} onChange={(e) => setBuscaPassageiro(e.target.value)} placeholder="Buscar..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500" />
          </div>
          <div className="w-full space-y-1.5 sm:w-48">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Motorista</label>
            <input value={buscaMotorista} onChange={(e) => setBuscaMotorista(e.target.value)} placeholder="Buscar..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500" />
          </div>
          <div className="w-full space-y-1.5 sm:w-52">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Motivo</label>
            <select value={motivoFiltro} onChange={(e) => setMotivoFiltro(e.target.value as typeof motivoFiltro)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              {(Object.keys(MOTIVO_LABEL) as CancelamentoMotivo[]).map((m) => <option key={m} value={m}>{MOTIVO_LABEL[m]}</option>)}
            </select>
          </div>
          <div className="w-full space-y-1.5 sm:w-36">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Período</label>
            <select value={periodo} onChange={(e) => setPeriodo(e.target.value as typeof periodo)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500">
              {(["Todos", "Hoje", "7 Dias", "30 Dias"] as const).map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Código</th>
              <th className="px-4 py-3">Quem Cancelou</th>
              <th className="px-4 py-3">Motivo</th>
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
            ) : filtradas.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-400">Nenhuma corrida cancelada encontrada.</td></tr>
            ) : filtradas.map((c) => (
              <tr key={c.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle font-mono text-xs font-semibold text-white">{c.id.slice(0, 8).toUpperCase()}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{c.cancelamentoMotivo ? QUEM_CANCELOU[c.cancelamentoMotivo] : "—"}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{c.cancelamentoMotivo ? MOTIVO_LABEL[c.cancelamentoMotivo] : c.cancelamentoDescricao ?? "—"}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{new Date(c.canceladoAt ?? c.updatedAt).toLocaleString("pt-BR")}</td>
                <td className="px-4 py-2.5 align-middle"><span className="inline-flex items-center gap-1 rounded-full border border-red-800/40 bg-red-500/10 px-2.5 py-0.5 text-xs font-semibold text-red-300"><XCircle size={11} /> Cancelada</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default CorridasCanceladas;
