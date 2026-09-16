import React, { useEffect, useState } from "react";
import { Copy, Gift, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import NumberInput from "../../../../components/ui/number-input";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { Switch } from "../../../../components/ui/switch";
import {
  IndiqueGanhe, indiqueGanheService, RECOMPENSAS_INDICACAO, RecompensaIndicacao, REGRAS_INDICACAO, RegraIndicacao,
  referralsFranquiaService, ResumoFranquia, TIPOS_INDICACAO, TipoIndicacao,
} from "../../../../services/marketing-mock.service";
import { MarketingPageHeader, MarketingTopNav, SectionCard, StatTile, TenantSelectField } from "../../components/shared";

// Certificação Final de Evidências — Item 6 (Franquia→Franquia precisa de
// UI?): sim — sem isto, o motor/API (já reais e testados) eram inacessíveis
// pra qualquer franquia de verdade, só um engenheiro chamando a API direto
// conseguia ver o próprio código de indicação. Card de autoatendimento:
// código real, indicações e ganho — reaproveita GET /referrals/franquias/resumo.
const CardIndiqueGanheFranquia: React.FC<{ tenantId: string }> = ({ tenantId }) => {
  const [resumo, setResumo] = useState<ResumoFranquia | null>(null);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    setResumo(null);
    referralsFranquiaService.getResumo(tenantId).then(setResumo).catch(() => setResumo(null));
  }, [tenantId]);

  if (!resumo) return null;

  const copiarCodigo = () => {
    void navigator.clipboard.writeText(resumo.codigo).then(() => {
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    });
  };

  return (
    <SectionCard title="Meu Código — Indique uma Franquia" description="Compartilhe com outra franquia no cadastro dela (Matriz > Nova Franquia) e ganhe quando ela for homologada.">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2.5">
          <span className="font-mono text-lg font-bold tracking-[0.2em] text-white">{resumo.codigo}</span>
          <button onClick={copiarCodigo} title="Copiar código" className="rounded-md border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-blue-500 hover:text-white">
            <Copy size={14} />
          </button>
          {copiado && <span className="text-xs text-emerald-400">Copiado!</span>}
        </div>
        <StatTile icon={<Gift size={16} />} label="Indicações" value={resumo.totalIndicacoes} />
        <StatTile icon={<Gift size={16} />} label="Bonificadas" value={resumo.bonificadas} accent="text-emerald-400" />
        <StatTile icon={<Gift size={16} />} label="Ganho Total" value={resumo.ganhoTotal.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} accent="text-emerald-400" />
      </div>
      {resumo.indicacoes.length > 0 && (
        <div className="mt-4 overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr><th className="px-4 py-2.5">Franquia Indicada</th><th className="px-4 py-2.5">Status</th><th className="px-4 py-2.5">Valor</th></tr>
            </thead>
            <tbody>
              {resumo.indicacoes.map((i) => (
                <tr key={i.id} className="border-b border-neutral-800">
                  <td className="px-4 py-2.5 text-white">{i.franquiaNome}</td>
                  <td className="px-4 py-2.5 text-neutral-300">{i.status === "BONIFICADO" ? "Bonificada" : i.status === "REJEITADO" ? "Rejeitada" : "Aguardando homologação"}</td>
                  <td className="px-4 py-2.5 text-neutral-300">{i.valor != null ? Number(i.valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
};

const FORM_VAZIO = {
  tenantId: "", nome: "", tipo: "PASSAGEIRO_PASSAGEIRO" as TipoIndicacao, recompensaTipo: "CUPOM" as RecompensaIndicacao,
  recompensaValor: 0, regra: "CADASTRO" as RegraIndicacao, regraValor: "",
};

const IndiqueGanhePage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [programas, setProgramas] = useState<IndiqueGanhe[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    indiqueGanheService.list(rede.tenantId).then(setProgramas).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const abrirNovo = () => { setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.nome.trim()) return;
    setSalvando(true);
    await indiqueGanheService.create({
      tenantId, nome: form.nome, tipo: form.tipo, recompensaTipo: form.recompensaTipo,
      recompensaValor: Number(form.recompensaValor) || 0, regra: form.regra,
      regraValor: form.regraValor ? Number(form.regraValor) : null,
    }, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const toggleAtivo = async (p: IndiqueGanhe) => { await indiqueGanheService.toggleAtivo(p.id, !p.ativo, user?.name ?? "Sistema"); carregar(); };
  const remover = async (p: IndiqueGanhe) => { await indiqueGanheService.remove(p.id, user?.name ?? "Sistema"); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketingPageHeader
        title="Indique e Ganhe"
        subtitle="Programas de indicação entre passageiros, motoristas e franquias."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Programa</button>}
      />
      <MarketingTopNav />
      <RedeVisaoBar />

      {rede.tenantId && <CardIndiqueGanheFranquia tenantId={rede.tenantId} />}

      <SectionCard title="Programas de Indicação" description={`${programas.length} programa(s) cadastrado(s).`}>
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : programas.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-400">Nenhum programa de indicação cadastrado.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {programas.map((p) => (
              <div key={p.id} className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
                <div className="flex items-center gap-2">
                  <Gift size={16} className="text-purple-400" />
                  <p className="font-semibold text-white">{p.nome}</p>
                </div>
                <p className="mt-1 text-xs text-neutral-400">{TIPOS_INDICACAO.find((t) => t.value === p.tipo)?.label}</p>
                <div className="mt-2 space-y-0.5 text-xs text-neutral-400">
                  <p>Recompensa: <span className="font-semibold text-emerald-400">{RECOMPENSAS_INDICACAO.find((r) => r.value === p.recompensaTipo)?.label} — {p.recompensaValor}</span></p>
                  <p>Regra: {REGRAS_INDICACAO.find((r) => r.value === p.regra)?.label}{p.regraValor != null ? ` (${p.regraValor})` : ""}</p>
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
        <DialogContent>
          <DialogHeader><DialogTitle>Novo Programa Indique e Ganhe</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome</label>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo</label>
              <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as TipoIndicacao })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {TIPOS_INDICACAO.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Regra</label>
              <select value={form.regra} onChange={(e) => setForm({ ...form, regra: e.target.value as RegraIndicacao })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {REGRAS_INDICACAO.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>
            {(form.regra === "QUANTIDADE_CORRIDAS" || form.regra === "PERIODO_MINIMO") && (
              <div className="space-y-2.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">{form.regra === "QUANTIDADE_CORRIDAS" ? "Quantidade de Corridas" : "Dias Mínimos"}</label>
                <input type="number" min={1} value={form.regraValor} onChange={(e) => setForm({ ...form, regraValor: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
            )}
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Recompensa</label>
              <select value={form.recompensaTipo} onChange={(e) => setForm({ ...form, recompensaTipo: e.target.value as RecompensaIndicacao })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {RECOMPENSAS_INDICACAO.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Valor da Recompensa</label>
              <NumberInput value={form.recompensaValor} onChange={(n) => setForm({ ...form, recompensaValor: n })} placeholder="0,00" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : "Criar Programa"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default IndiqueGanhePage;
