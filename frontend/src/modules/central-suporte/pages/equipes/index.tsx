import React, { useEffect, useMemo, useState } from "react";
import { UserMinus, Users } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { Switch } from "../../../../components/ui/switch";
import { departamentosService, Departamento, Funcionario, funcionariosService } from "../../../../services/recursos-humanos-mock.service";
import { AREAS_SUPORTE, AreaSuporte, EquipeOverlay, equipeSuporteService } from "../../../../services/central-suporte-mock.service";
import { SectionCard, SuportePageHeader, SuporteTopNav } from "../../components/shared";

const EquipesPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [overlay, setOverlay] = useState<EquipeOverlay[]>([]);
  const [loading, setLoading] = useState(true);
  const [adicionarId, setAdicionarId] = useState("");
  const [areaNova, setAreaNova] = useState<AreaSuporte>("TECNOLOGIA");

  const carregar = () => {
    setLoading(true);
    Promise.all([
      funcionariosService.list(rede.tenantId),
      departamentosService.list(rede.tenantId),
      equipeSuporteService.list(rede.tenantId),
    ]).then(([f, d, o]) => { setFuncionarios(f); setDepartamentos(d); setOverlay(o); }).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const nomeDepartamento = useMemo(() => new Map(departamentos.map((d) => [d.id, d.nome])), [departamentos]);
  const funcionarioPorId = useMemo(() => new Map(funcionarios.map((f) => [f.id, f])), [funcionarios]);

  const equipe = useMemo(() => overlay
    .map((o) => ({ overlay: o, funcionario: funcionarioPorId.get(o.funcionarioId) }))
    .filter((e) => e.funcionario), [overlay, funcionarioPorId]);

  const disponiveisParaAdicionar = useMemo(() => {
    const idsNaEquipe = new Set(overlay.map((o) => o.funcionarioId));
    return funcionarios.filter((f) => !idsNaEquipe.has(f.id));
  }, [funcionarios, overlay]);

  const adicionar = async () => {
    if (!adicionarId || !rede.tenantId) return;
    await equipeSuporteService.upsert(rede.tenantId, adicionarId, areaNova, true, user?.name ?? "Sistema");
    setAdicionarId("");
    carregar();
  };

  const atualizarArea = async (funcionarioId: string, area: AreaSuporte, disponivel: boolean) => {
    if (!rede.tenantId) return;
    await equipeSuporteService.upsert(rede.tenantId, funcionarioId, area, disponivel, user?.name ?? "Sistema");
    carregar();
  };

  const remover = async (funcionarioId: string) => {
    if (!rede.tenantId) return;
    await equipeSuporteService.remove(funcionarioId, rede.tenantId, user?.name ?? "Sistema");
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <SuportePageHeader title="Equipes" subtitle="Gestão dos atendentes do Service Desk, por área de atuação." />
      <SuporteTopNav />
      <RedeVisaoBar />

      <SectionCard title="Adicionar à Equipe de Suporte" description="Selecione um colaborador já cadastrado em Recursos Humanos.">
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="min-w-[220px] space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Funcionário</label>
            <select value={adicionarId} onChange={(e) => setAdicionarId(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
              <option value="">Selecione...</option>
              {disponiveisParaAdicionar.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Área</label>
            <select value={areaNova} onChange={(e) => setAreaNova(e.target.value as AreaSuporte)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
              {AREAS_SUPORTE.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
            </select>
          </div>
          <button onClick={() => void adicionar()} disabled={!adicionarId} className="inline-flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"><Users size={15} /> Adicionar</button>
        </div>
      </SectionCard>

      <SectionCard title="Equipe de Suporte" description={`${equipe.length} atendente(s) cadastrado(s).`}>
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Nome</th>
                <th className="px-4 py-2.5">Departamento</th>
                <th className="px-4 py-2.5">Cargo</th>
                <th className="px-4 py-2.5">Email</th>
                <th className="px-4 py-2.5">Telefone</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Área</th>
                <th className="px-4 py-2.5">Disponível</th>
                <th className="px-4 py-2.5"></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : equipe.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-400">Nenhum atendente na equipe de suporte.</td></tr>
              ) : equipe.map(({ overlay: o, funcionario: f }) => (
                <tr key={o.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{f!.nome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{f!.departamentoId ? nomeDepartamento.get(f!.departamentoId) ?? "—" : "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{f!.cargo ?? "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{f!.email}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{f!.telefone ?? f!.celular ?? "—"}</td>
                  <td className="px-4 py-2.5 align-middle">
                    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${f!.status === "ATIVO" ? "border-emerald-800/40 bg-emerald-500/10 text-emerald-300" : "border-neutral-700 bg-neutral-800 text-neutral-400"}`}>{f!.status}</span>
                  </td>
                  <td className="px-4 py-2.5 align-middle">
                    <select value={o.area} onChange={(e) => void atualizarArea(o.funcionarioId, e.target.value as AreaSuporte, o.disponivel)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                      {AREAS_SUPORTE.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                    </select>
                  </td>
                  <td className="px-4 py-2.5 align-middle">
                    <Switch checked={o.disponivel} onCheckedChange={(v) => void atualizarArea(o.funcionarioId, o.area, v)} />
                  </td>
                  <td className="px-4 py-2.5 align-middle">
                    <button onClick={() => void remover(o.funcionarioId)} title="Remover da equipe" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-400 transition hover:border-red-600 hover:text-red-300"><UserMinus size={14} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

export default EquipesPage;
