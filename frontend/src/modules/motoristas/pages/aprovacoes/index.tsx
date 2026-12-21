import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClipboardCheck, Search, UserRound } from "lucide-react";
import { listarMotoristas, Motorista, MotoristaStatus } from "../../../../services/motoristas.service";
import { MotoristasPageHeader, MotoristasTopNav, MotoristaStatusBadge } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useCarregamento } from "../../../../hooks/useCarregamento";

// Tela 01 — Listagem de Aprovações: todo motorista que ainda não está
// ATIVO/BLOQUEADO/INATIVO passa por aqui. "Analisar Cadastro" abre a página
// completa (Tela 02, aprovacoes/:id) — sem modal, sem drawer.
const FILTROS: { value: MotoristaStatus | "TODOS"; label: string }[] = [
  { value: "TODOS", label: "Todos" },
  { value: "PENDENTE", label: "Pendentes" },
  { value: "EM_ANALISE", label: "Em Análise" },
  { value: "DOCUMENTACAO_PENDENTE", label: "Documentação Pendente" },
  { value: "AGUARDANDO_CORRECAO", label: "Aguardando Correção" },
  { value: "ATIVO", label: "Aprovados" },
  { value: "REPROVADO", label: "Reprovados" },
];

// Fila de análise = tudo que não é um estado "terminal" fora do fluxo de
// aprovação (ATIVO/REPROVADO só aparecem quando o filtro pede explicitamente).
const STATUS_EM_FLUXO: MotoristaStatus[] = ["PENDENTE", "EM_ANALISE", "DOCUMENTACAO_PENDENTE", "AGUARDANDO_CORRECAO"];

const Aprovacoes: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [filtro, setFiltro] = useState<MotoristaStatus | "TODOS">("TODOS");
  const [busca, setBusca] = useState("");

  const { loading } = useCarregamento(() => {
    return listarMotoristas({ tenantId: rede.tenantId, limit: 500 })
      .then((res) => setMotoristas(res.data));
  }, [rede.tenantId]);

  const filtrados = useMemo(() => {
    const base = filtro === "TODOS" ? motoristas.filter((m) => STATUS_EM_FLUXO.includes(m.status)) : motoristas.filter((m) => m.status === filtro);
    const q = busca.trim().toLowerCase();
    if (!q) return base;
    return base.filter((m) =>
      m.name.toLowerCase().includes(q) ||
      m.cpf?.toLowerCase().includes(q) ||
      m.phone?.toLowerCase().includes(q) ||
      m.email?.toLowerCase().includes(q),
    );
  }, [motoristas, filtro, busca]);

  return (
    <div className="space-y-4 p-6 text-white">
      <MotoristasPageHeader title="Aprovações" subtitle="Motoristas aguardando análise de cadastro." helpKey="motoristas.aprovacoes" back />
      <MotoristasTopNav />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="lg:flex-1"><RedeVisaoBar /></div>
        <div className="relative w-full lg:w-72">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Nome, CPF, telefone ou e-mail..."
            className="w-full rounded-lg border border-neutral-800 bg-neutral-900 py-2 pl-9 pr-3 text-sm text-white outline-none transition focus:border-blue-500"
          />
        </div>
      </div>

      <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1">
        {FILTROS.map((f) => (
          <button key={f.value} onClick={() => setFiltro(f.value)} className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition ${filtro === f.value ? "bg-[#0055FF] text-white" : "bg-neutral-900 text-neutral-300 hover:bg-neutral-800 border border-neutral-800"}`}>
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-neutral-500">Carregando fila de aprovação...</p>
      ) : filtrados.length === 0 ? (
        <p className="py-10 text-center text-sm text-neutral-400">Nenhum motorista nesta situação.</p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
          {filtrados.map((m, i) => (
            <div
              key={m.id}
              role="link"
              tabIndex={0}
              onClick={() => navigate(`/motoristas/aprovacoes/${m.id}`)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); navigate(`/motoristas/aprovacoes/${m.id}`); } }}
              className={`flex cursor-pointer items-center gap-3 px-4 py-2.5 transition hover:bg-neutral-900/60 focus-visible:bg-neutral-900/60 focus-visible:outline-none ${i !== filtrados.length - 1 ? "border-b border-neutral-800" : ""}`}>
              {m.profilePhotoUrl ? (
                <img src={m.profilePhotoUrl} alt={m.name} className="h-9 w-9 shrink-0 rounded-full object-cover" />
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-neutral-800 text-neutral-500"><UserRound size={16} /></div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">{m.name}</p>
                <p className="truncate text-xs text-neutral-500">{m.city ? `${m.city}${m.state ? `/${m.state}` : ""}` : "Cidade não informada"}</p>
              </div>
              <MotoristaStatusBadge status={m.status} />
              <span className="hidden shrink-0 text-xs text-neutral-500 sm:inline">{new Date(m.createdAt).toLocaleDateString("pt-BR")}</span>
              <span
                aria-hidden="true"
                title="Analisar Cadastro"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-blue-500 hover:text-white"
              >
                <ClipboardCheck size={14} />
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Aprovacoes;
