import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, CheckCircle, AlertTriangle } from "lucide-react";

const cidadesMock = [
  { id: "C-001", nome: "Catanduva", uf: "SP", tipo: "FRANQUIA", tenant: "T-001" },
  { id: "C-002", nome: "Araraquara", uf: "SP", tipo: "FRANQUIA", tenant: "T-002" },
  { id: "C-003", nome: "Ribeirão Preto", uf: "SP", tipo: "PRÓPRIA", tenant: "T-003" },
  { id: "C-005", nome: "Campinas", uf: "SP", tipo: "WHITE_LABEL", tenant: "T-005" },
  { id: "C-006", nome: "Bauru", uf: "SP", tipo: "FRANQUIA", tenant: "T-006" },
];

const tenantsMock = [
  { id: "T-001", nome: "Catanduva Mobilidade Ltda" },
  { id: "T-002", nome: "Araraquara Drive Ltda" },
  { id: "T-007", nome: "Nova Operação SP Norte" },
  { id: "T-008", nome: "Move Brasil White Label" },
];

const TransferirCidade: React.FC = () => {
  const navigate = useNavigate();
  const [cidadeSelecionada, setCidadeSelecionada] = useState("");
  const [tenantDestino, setTenantDestino] = useState("");
  const [motivo, setMotivo] = useState("");
  const [confirmado, setConfirmado] = useState(false);

  const cidade = cidadesMock.find((c) => c.id === cidadeSelecionada);
  const tenant = tenantsMock.find((t) => t.id === tenantDestino);

  const isValid =
    cidadeSelecionada &&
    tenantDestino &&
    tenantDestino !== cidade?.tenant &&
    motivo.trim().length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setConfirmado(true);
    setTimeout(() => navigate("/cidades"), 2500);
  };

  if (confirmado) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <CheckCircle size={56} className="text-emerald-400" />
        <h2 className="text-2xl font-bold text-white">Transferência realizada!</h2>
        <p className="text-neutral-400 text-sm">
          {cidade?.nome} foi transferida para o tenant{" "}
          <span className="text-white font-semibold">{tenant?.nome}</span>.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 max-w-xl">
      <div>
        <h2 className="text-xl font-bold text-white">Transferir Cidade</h2>
        <p className="text-neutral-400 text-sm mt-1">
          Transfere a gestão de uma cidade para outro tenant ativo na plataforma.
          A operação gera auditoria automática (RN-PM-004).
        </p>
      </div>

      <div className="flex items-center gap-3 p-4 bg-amber-900/20 border border-amber-800/50 rounded-xl">
        <AlertTriangle size={18} className="text-amber-400 shrink-0" />
        <p className="text-amber-300 text-xs">
          Toda transferência deve ser registrada com motivo e só pode ser realizada por MASTER_ADMIN (RN-PM-001).
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
            Cidade a Transferir *
          </label>
          <select
            value={cidadeSelecionada}
            onChange={(e) => { setCidadeSelecionada(e.target.value); setTenantDestino(""); }}
            required
            className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors"
          >
            <option value="">Selecione a cidade</option>
            {cidadesMock.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome} — {c.uf} (Tenant atual: {c.tenant})
              </option>
            ))}
          </select>
        </div>

        {cidade && (
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex items-center gap-4">
            <div>
              <p className="text-xs text-neutral-500">Tenant atual</p>
              <p className="text-sm text-white font-semibold">{cidade.tenant}</p>
              <p className="text-xs text-neutral-400">{cidade.tipo}</p>
            </div>
            <ArrowRight size={20} className="text-[#0055FF] mx-2" />
            <div>
              <p className="text-xs text-neutral-500">Tenant destino</p>
              <p className="text-sm text-white font-semibold">
                {tenantDestino || "—"}
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
            Tenant Destino *
          </label>
          <select
            value={tenantDestino}
            onChange={(e) => setTenantDestino(e.target.value)}
            required
            disabled={!cidadeSelecionada}
            className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors disabled:opacity-50"
          >
            <option value="">Selecione o tenant destino</option>
            {tenantsMock
              .filter((t) => t.id !== cidade?.tenant)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id} — {t.nome}
                </option>
              ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
            Motivo da Transferência *
          </label>
          <textarea
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            rows={3}
            placeholder="Descreva o motivo da transferência..."
            required
            className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] transition-colors resize-none"
          />
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={!isValid}
            className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-[#0055FF] text-white border border-[#0047DD] hover:bg-[#1A6BFF] disabled:opacity-40 disabled:cursor-not-allowed transition-all"
          >
            Confirmar Transferência
          </button>
          <button
            type="button"
            onClick={() => navigate("/cidades")}
            className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700 transition-all"
          >
            Cancelar
          </button>
        </div>
      </form>
    </div>
  );
};

export default TransferirCidade;
