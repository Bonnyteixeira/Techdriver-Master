import React, { useEffect, useState } from "react";
import { Pencil } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { Input } from "../../../../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import { serviceCategoriesService, ServiceCategory } from "../../../../services/service-categories.service";
import { regrasCategoriaService, RegraCategoria, METODOS, MetodoDistribuicao } from "../../../../services/central-despacho-mock.service";
import { CentralDespachoPageHeader, CentralDespachoTopNav, SectionCard, MetodoBadge, Toggle } from "../../components/shared";

const RegrasPorCategoria: React.FC = () => {
  const rede = useRedeVisao();
  const [categorias, setCategorias] = useState<ServiceCategory[]>([]);
  const [regras, setRegras] = useState<RegraCategoria[]>([]);
  const [loading, setLoading] = useState(true);
  const [editando, setEditando] = useState<RegraCategoria | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<string | null>(null);

  const carregar = async () => {
    const cats = await serviceCategoriesService.list(rede.tenantId).catch(() => []);
    const rg = await regrasCategoriaService.list(rede.tenantId);
    setCategorias(cats);
    setRegras(rg);
    setLoading(false);
  };

  useEffect(() => {
    let ativo = true;
    void (async () => {
      const cats = await serviceCategoriesService.list(rede.tenantId).catch(() => []);
      const rg = await regrasCategoriaService.list(rede.tenantId);
      if (!ativo) return;
      setCategorias(cats);
      setRegras(rg);
      setLoading(false);
    })();
    return () => { ativo = false; };
  }, [rede.tenantId]);

  const salvar = async () => {
    if (!editando) return;
    setSalvando(true);
    setErroSalvar(null);
    try {
      await regrasCategoriaService.upsert(rede.tenantId, editando);
      setEditando(null);
      await carregar();
    } catch (err: any) {
      // Gate Enterprise: backend rejeita (403) metodo=ESPECIFICO quando o
      // papel de quem salva não está autorizado em Métodos de Distribuição
      // → Motorista Específico → "Quem pode utilizar".
      setErroSalvar(err?.response?.data?.message ?? err?.message ?? "Não foi possível salvar a regra.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralDespachoPageHeader title="Regras por Categoria" subtitle="Comportamento individual de despacho para cada categoria de serviço." />
      <CentralDespachoTopNav />
      <RedeVisaoBar />

      <SectionCard title="Categorias" className="!p-0">
        <div className="overflow-x-auto rounded-xl">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-3">Categoria</th>
                <th className="px-4 py-3">Método</th>
                <th className="px-4 py-3">Tempo de Aceite</th>
                <th className="px-4 py-3">Raio Inicial</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : regras.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhuma categoria cadastrada em Categorias de Serviço.</td></tr>
              ) : regras.map((r) => (
                <tr key={r.categoriaId} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{r.categoriaNome}</td>
                  <td className="px-4 py-2.5 align-middle"><MetodoBadge metodo={r.metodo} /></td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{r.tempoAceiteSeg}s</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{r.raioInicialKm} km</td>
                  <td className="px-4 py-2.5 align-middle">
                    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${r.ativo ? "border-emerald-800/40 bg-emerald-500/10 text-emerald-300" : "border-neutral-700 bg-neutral-800 text-neutral-400"}`}>{r.ativo ? "Ativa" : "Inativa"}</span>
                  </td>
                  <td className="px-4 py-2.5 align-middle text-right">
                    <button onClick={() => { setErroSalvar(null); setEditando(r); }} title="Editar" className="rounded-lg p-1.5 text-neutral-400 transition hover:bg-neutral-800 hover:text-white"><Pencil size={15} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {editando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setEditando(null)}>
          <div className="w-full max-w-lg space-y-3.5 rounded-xl border border-neutral-800 bg-neutral-900 p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-white">Configurar — {editando.categoriaNome}</h3>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-neutral-400">Método de Distribuição</label>
              <Select value={editando.metodo} onValueChange={(v) => setEditando({ ...editando, metodo: v as MetodoDistribuicao })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {METODOS.filter((m) => !m.futuro).map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Tempo de Aceite (s)" type="number" min={1} value={editando.tempoAceiteSeg} onChange={(e) => setEditando({ ...editando, tempoAceiteSeg: Number(e.target.value) })} />
              <Input label="Raio Inicial (km)" type="number" min={0} step="0.5" value={editando.raioInicialKm} onChange={(e) => setEditando({ ...editando, raioInicialKm: Number(e.target.value) })} />
              <Input label="Raio Máximo (km)" type="number" min={1} value={editando.raioMaximoKm} onChange={(e) => setEditando({ ...editando, raioMaximoKm: Number(e.target.value) })} />
            </div>
            <div className="flex items-center justify-between gap-4 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3.5 py-2.5">
              <p className="text-sm font-semibold text-white">Expansão Automática</p>
              <Toggle ativo={editando.expansaoAutomatica} onChange={(v) => setEditando({ ...editando, expansaoAutomatica: v })} />
            </div>
            <div className="flex items-center justify-between gap-4 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3.5 py-2.5">
              <p className="text-sm font-semibold text-white">Categoria Ativa</p>
              <Toggle ativo={editando.ativo} onChange={(v) => setEditando({ ...editando, ativo: v })} />
            </div>
            {erroSalvar && <p className="text-sm text-red-400">{erroSalvar}</p>}
            <div className="flex gap-2 pt-1">
              <button onClick={() => void salvar()} disabled={salvando} className="flex-1 rounded-lg bg-[#0055FF] py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar"}</button>
              <button onClick={() => setEditando(null)} className="flex-1 rounded-lg border border-neutral-700 py-2 text-sm text-neutral-300 hover:bg-neutral-800">Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RegrasPorCategoria;
