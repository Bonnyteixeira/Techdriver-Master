import React, { useEffect, useState } from "react";
import { Award, Plus, Trash2, X } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { Switch } from "../../../../components/ui/switch";
import {
  fidelidadeService, NivelFidelidade, ProgramaFidelidade, TIPOS_RECOMPENSA, TipoRecompensa,
} from "../../../../services/marketing-mock.service";
import { MarketingPageHeader, MarketingTopNav, SectionCard, TenantSelectField } from "../../components/shared";

const NIVEL_VAZIO: NivelFidelidade = { corridasNecessarias: 10, recompensaTipo: "CUPOM", recompensaDescricao: "" };

const FidelidadePage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [programas, setProgramas] = useState<ProgramaFidelidade[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [tenantId, setTenantId] = useState("");
  const [nome, setNome] = useState("");
  const [niveis, setNiveis] = useState<NivelFidelidade[]>([{ ...NIVEL_VAZIO }]);

  const carregar = () => {
    setLoading(true);
    fidelidadeService.list(rede.tenantId).then(setProgramas).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const abrirNovo = () => {
    setTenantId(rede.tenantId ?? "");
    setNome("");
    setNiveis([{ ...NIVEL_VAZIO }]);
    setModalAberto(true);
  };

  const salvar = async () => {
    const tid = rede.isMaster ? tenantId : rede.tenantId;
    if (!tid || !nome.trim() || niveis.length === 0) return;
    setSalvando(true);
    await fidelidadeService.create({ tenantId: tid, nome, niveis }, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const toggleAtivo = async (p: ProgramaFidelidade) => { await fidelidadeService.toggleAtivo(p.id, !p.ativo, user?.name ?? "Sistema"); carregar(); };
  const remover = async (p: ProgramaFidelidade) => { await fidelidadeService.remove(p.id, user?.name ?? "Sistema"); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketingPageHeader
        title="Fidelidade"
        subtitle="Programas de recompensa por volume de corridas."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Programa</button>}
      />
      <MarketingTopNav />
      <RedeVisaoBar />

      <SectionCard title="Programas de Fidelidade" description={`${programas.length} programa(s) cadastrado(s).`}>
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : programas.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-400">Nenhum programa de fidelidade cadastrado.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {programas.map((p) => (
              <div key={p.id} className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Award size={16} className="text-amber-400" />
                    <p className="font-semibold text-white">{p.nome}</p>
                  </div>
                </div>
                <div className="mt-2.5 space-y-1.5">
                  {[...p.niveis].sort((a, b) => a.corridasNecessarias - b.corridasNecessarias).map((n, idx) => (
                    <div key={idx} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-900 px-2.5 py-1.5 text-xs">
                      <span className="text-neutral-300">{n.corridasNecessarias} corridas</span>
                      <span className="font-semibold text-emerald-400">{TIPOS_RECOMPENSA.find((t) => t.value === n.recompensaTipo)?.label}{n.recompensaDescricao ? ` — ${n.recompensaDescricao}` : ""}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs text-neutral-400">
                    <Switch checked={p.ativo} onCheckedChange={() => void toggleAtivo(p)} /> {p.ativo ? "Ativo" : "Pausado"}
                  </label>
                  <button onClick={() => void remover(p)} title="Excluir" className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-red-600 hover:text-red-300"><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>Novo Programa de Fidelidade</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <TenantSelectField tenantId={tenantId} onChange={setTenantId} />
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome do Programa</label>
              <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Clube TechDriver" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>

            <div className="space-y-2 border-t border-neutral-800 pt-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Níveis de Recompensa</p>
                <button type="button" onClick={() => setNiveis([...niveis, { ...NIVEL_VAZIO }])} className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1 text-xs font-semibold text-neutral-300 transition hover:border-[#0055FF]"><Plus size={13} /> Adicionar Nível</button>
              </div>
              {niveis.map((n, idx) => (
                <div key={idx} className="grid grid-cols-[100px_140px_1fr_auto] items-end gap-2 rounded-lg border border-neutral-800 bg-neutral-950 p-2.5">
                  <div className="space-y-2">
                    <label className="text-[10px] uppercase tracking-[0.1em] text-neutral-500">Corridas</label>
                    <input type="number" min={1} value={n.corridasNecessarias} onChange={(e) => setNiveis(niveis.map((x, i) => i === idx ? { ...x, corridasNecessarias: +e.target.value } : x))} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] uppercase tracking-[0.1em] text-neutral-500">Recompensa</label>
                    <select value={n.recompensaTipo} onChange={(e) => setNiveis(niveis.map((x, i) => i === idx ? { ...x, recompensaTipo: e.target.value as TipoRecompensa } : x))} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                      {TIPOS_RECOMPENSA.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] uppercase tracking-[0.1em] text-neutral-500">Descrição</label>
                    <input value={n.recompensaDescricao} onChange={(e) => setNiveis(niveis.map((x, i) => i === idx ? { ...x, recompensaDescricao: e.target.value } : x))} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
                  </div>
                  <button type="button" onClick={() => setNiveis(niveis.filter((_, i) => i !== idx))} disabled={niveis.length === 1} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-red-600 hover:text-red-300 disabled:opacity-30"><X size={14} /></button>
                </div>
              ))}
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!nome.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : "Criar Programa"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default FidelidadePage;
