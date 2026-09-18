import React, { useEffect, useMemo, useState } from "react";
import { CheckCheck, ExternalLink, Plus, Siren } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { fmtDateTime } from "../../../../lib/utils";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { listarCorridas, Corrida, CorridaStatus } from "../../../../services/corridas.service";
import { PanicoEvento, panicoService } from "../../../../services/seguranca-risco-mock.service";
import { SectionCard, SegurancaPageHeader, SegurancaTopNav, StatusPanicoBadge, TenantSelectField } from "../../components/shared";

const ATIVAS: CorridaStatus[] = ["MOTORISTA_ACEITO", "MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU", "EM_ANDAMENTO"];

const FORM_VAZIO = { tenantId: "", motoristaId: "", corridaId: "", observacoes: "" };

const PanicoPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [panicos, setPanicos] = useState<PanicoEvento[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [filtroStatus, setFiltroStatus] = useState("");

  const carregar = () => {
    setLoading(true);
    Promise.all([
      panicoService.list(rede.tenantId),
      listarMotoristas({ tenantId: rede.tenantId, limit: 200 }),
      listarCorridas({ tenantId: rede.tenantId, limit: 200 }),
    ]).then(([pa, mo, co]) => { setPanicos(pa); setMotoristas(mo.data); setCorridas(co.data); })
      .finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const corridasAtivas = useMemo(() => corridas.filter((c) => ATIVAS.includes(c.status)), [corridas]);

  const filtrados = useMemo(() => filtroStatus ? panicos.filter((p) => p.status === filtroStatus) : panicos, [panicos, filtroStatus]);

  const abrirNovo = () => { setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    const motorista = motoristas.find((m) => m.id === form.motoristaId);
    if (!tenantId || !motorista) return;
    setSalvando(true);
    const corrida = corridas.find((c) => c.id === form.corridaId);
    await panicoService.acionar({
      tenantId, motoristaId: motorista.id, motoristaNome: motorista.name, corridaId: form.corridaId || null,
      lat: corrida?.origemLat ?? -21.6, lng: corrida?.origemLng ?? -48.5, dataHora: new Date().toISOString(), observacoes: form.observacoes,
    });
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const reconhecer = async (id: string) => { await panicoService.reconhecer(id, user?.name ?? "Sistema"); carregar(); };
  const encerrar = async (id: string) => { await panicoService.encerrar(id, user?.name ?? "Sistema"); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <SegurancaPageHeader
        title="Botões de Pânico"
        subtitle="Integração com o botão de emergência do App Motorista — alertas em tempo real para Central Operacional Live, Central de Atendimento e Segurança & Riscos."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-500"><Plus size={16} /> Simular Acionamento</button>}
      />
      <SegurancaTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</label>
          <select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            <option value="ATIVO">Ativo</option>
            <option value="RECONHECIDO">Reconhecido</option>
            <option value="ENCERRADO">Encerrado</option>
          </select>
        </div>
      </div>

      <SectionCard title="Acionamentos" description={`${filtrados.length} registro(s) encontrado(s).`} accent="#FB7185">
        <div className="space-y-2.5">
          {loading ? (
            <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
          ) : filtrados.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-400">Nenhum acionamento registrado.</p>
          ) : filtrados.map((p) => (
            <div key={p.id} className={`rounded-xl border p-4 ${p.status === "ATIVO" ? "border-red-800/50 bg-red-500/5" : "border-neutral-800 bg-neutral-900"}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Siren className={p.status === "ATIVO" ? "text-red-400" : "text-neutral-500"} size={20} />
                  <div>
                    <p className="font-semibold text-white">{p.motoristaNome}</p>
                    <p className="text-xs text-neutral-400">{fmtDateTime(p.dataHora)} · GPS: {p.lat.toFixed(4)}, {p.lng.toFixed(4)}</p>
                    {p.observacoes && <p className="mt-1 text-xs text-neutral-500">{p.observacoes}</p>}
                    {p.reconhecidoPor && <p className="mt-1 text-xs text-neutral-500">Reconhecido por {p.reconhecidoPor} em {p.reconhecidoEm && fmtDateTime(p.reconhecidoEm)}</p>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPanicoBadge status={p.status} />
                  <button onClick={() => navigate("/central-operacional-live")} title="Ver na Central Operacional Live" className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1 text-xs font-semibold text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><ExternalLink size={13} /> Central Live</button>
                  {p.status === "ATIVO" && (
                    <button onClick={() => void reconhecer(p.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-amber-700 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/20">Reconhecer</button>
                  )}
                  {p.status !== "ENCERRADO" && (
                    <button onClick={() => void encerrar(p.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"><CheckCheck size={13} /> Encerrar</button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>Simular Acionamento de Pânico</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Motorista</label>
              <select value={form.motoristaId} onChange={(e) => setForm({ ...form, motoristaId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="">Selecione...</option>
                {motoristas.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Corrida (opcional)</label>
              <select value={form.corridaId} onChange={(e) => setForm({ ...form, corridaId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="">Nenhuma</option>
                {corridasAtivas.map((c) => <option key={c.id} value={c.id}>{c.origemEndereco} → {c.destinoEndereco}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Observações</label>
              <textarea rows={2} value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.motoristaId || salvando} onClick={() => void salvar()} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 transition disabled:opacity-50">{salvando ? "Enviando..." : "Acionar Pânico"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PanicoPage;
