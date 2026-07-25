import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, MessageCircleWarning, XCircle } from "lucide-react";
import { ativarPassageiro, listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { aprovacoesPassageirosService, AprovacaoPassageiro, StatusAprovacao } from "../../../../services/passageiros-mock.service";
import { PassageirosPageHeader, PassageirosTopNav, MotivoDialog } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";

const FILTROS: { value: StatusAprovacao | "TODOS"; label: string }[] = [
  { value: "TODOS", label: "Todos" },
  { value: "PENDENTE", label: "Pendente" },
  { value: "APROVADO", label: "Aprovado" },
  { value: "REPROVADO", label: "Reprovado" },
];

const STATUS_CLS: Record<StatusAprovacao, string> = {
  PENDENTE: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  APROVADO: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  REPROVADO: "text-red-300 bg-red-500/10 border-red-800/40",
};

const Aprovacoes: React.FC = () => {
  const rede = useRedeVisao();
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [decisoes, setDecisoes] = useState<AprovacaoPassageiro[]>([]);
  const [filtro, setFiltro] = useState<StatusAprovacao | "TODOS">("PENDENTE");
  const [loading, setLoading] = useState(true);
  const [reprovando, setReprovando] = useState<Passageiro | null>(null);
  const [feedback, setFeedback] = useState("");

  const carregar = () => {
    setLoading(true);
    Promise.all([listarPassageiros({ tenantId: rede.tenantId, limit: 200 }), aprovacoesPassageirosService.list()])
      .then(([res, dec]) => { setPassageiros(res.data); setDecisoes(dec); })
      .finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const decisaoMap = useMemo(() => new Map(decisoes.map((d) => [d.passageiroId, d])), [decisoes]);

  const linhas = useMemo(() => {
    return passageiros
      .map((p) => {
        const decisao = decisaoMap.get(p.id);
        const status: StatusAprovacao = decisao?.status ?? (p.status === "PENDENTE" ? "PENDENTE" : "APROVADO");
        return { passageiro: p, status, motivoReprovacao: decisao?.motivoReprovacao };
      })
      .filter((linha) => filtro === "TODOS" || linha.status === filtro);
  }, [passageiros, decisaoMap, filtro]);

  const aprovar = async (p: Passageiro) => {
    await ativarPassageiro(p.id).catch(() => null);
    await aprovacoesPassageirosService.decidir(p.id, "APROVADO");
    carregar();
  };

  const reprovar = async (motivo: string) => {
    if (!reprovando) return;
    await aprovacoesPassageirosService.decidir(reprovando.id, "REPROVADO", motivo);
    carregar();
  };

  const solicitarCorrecao = (p: Passageiro) => {
    setFeedback(`Solicitação de correção enviada para ${p.name} (${p.email}).`);
    setTimeout(() => setFeedback(""), 3000);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <PassageirosPageHeader title="Aprovações" subtitle="Central de validação dos novos cadastros de passageiros." helpKey="passageiros.aprovacoes" back />
      <PassageirosTopNav />
      <RedeVisaoBar />

      {feedback && <div className="rounded-lg border border-emerald-700 bg-emerald-900/20 p-3 text-sm text-emerald-200">{feedback}</div>}

      <div className="flex flex-nowrap gap-2 overflow-x-auto">
        {FILTROS.map((f) => (
          <button key={f.value} onClick={() => setFiltro(f.value)} className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition ${filtro === f.value ? "bg-[#0055FF] text-white" : "bg-neutral-900 text-neutral-300 hover:bg-neutral-800 border border-neutral-800"}`}>
            {f.label}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Nome</th>
              <th className="px-4 py-3">Telefone</th>
              <th className="px-4 py-3">E-mail</th>
              <th className="px-4 py-3">Data Cadastro</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
            ) : linhas.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhum cadastro nesta situação.</td></tr>
            ) : linhas.map(({ passageiro: p, status, motivoReprovacao }) => (
              <tr key={p.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle font-semibold text-white">{p.name}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{p.phone ?? "—"}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{p.email}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{new Date(p.createdAt).toLocaleDateString("pt-BR")}</td>
                <td className="px-4 py-2.5 align-middle">
                  <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CLS[status]}`}>{status === "PENDENTE" ? "Pendente" : status === "APROVADO" ? "Aprovado" : "Reprovado"}</span>
                  {motivoReprovacao && <p className="mt-1 max-w-xs truncate text-[11px] text-red-400" title={motivoReprovacao}>{motivoReprovacao}</p>}
                </td>
                <td className="px-4 py-2.5 align-middle">
                  {status === "PENDENTE" && (
                    <div className="flex gap-1.5">
                      <button onClick={() => void aprovar(p)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-800/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 transition"><CheckCircle2 size={14} /></button>
                      <button onClick={() => setReprovando(p)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-800/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 transition"><XCircle size={14} /></button>
                      <button onClick={() => solicitarCorrecao(p)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 hover:border-amber-500 hover:text-white transition"><MessageCircleWarning size={14} /></button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <MotivoDialog
        open={!!reprovando}
        onOpenChange={(open) => !open && setReprovando(null)}
        title={`Reprovar cadastro — ${reprovando?.name ?? ""}`}
        description="O motivo da reprovação é obrigatório e será exibido ao passageiro."
        confirmLabel="Reprovar Cadastro"
        destructive
        onConfirm={reprovar}
      />
    </div>
  );
};

export default Aprovacoes;
