import React, { useMemo, useState } from "react";
import { Plus, Unlock } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { fmtDateTime } from "../../../../lib/utils";
import { ativarMotorista, bloquearMotorista, listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { ativarPassageiro, bloquearPassageiro, listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { ativarVeiculo, bloquearVeiculo, listarVeiculos, Veiculo } from "../../../../services/veiculos.service";
import {
  AlvoBloqueio, ALVOS_BLOQUEIO, Bloqueio, bloqueiosService, MOTIVOS_BLOQUEIO, MotivoBloqueio,
} from "../../../../services/seguranca-risco-mock.service";
import { exportarCsv, SectionCard, SegurancaPageHeader, SegurancaTopNav, TenantSelectField } from "../../components/shared";
import { useCarregamento } from "../../../../hooks/useCarregamento";

const FORM_VAZIO = { tenantId: "", alvoTipo: "MOTORISTA" as AlvoBloqueio, alvoId: "", alvoNomeLivre: "", motivo: "FRAUDE" as MotivoBloqueio, observacoes: "" };

const BloqueiosPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [bloqueios, setBloqueios] = useState<Bloqueio[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [filtroAlvo, setFiltroAlvo] = useState("");
  const [filtroAtivo, setFiltroAtivo] = useState("ATIVOS");

  const { loading, recarregar: carregar } = useCarregamento(() => {
    return Promise.all([
      bloqueiosService.list(rede.tenantId),
      listarMotoristas({ tenantId: rede.tenantId, limit: 200 }),
      listarPassageiros({ tenantId: rede.tenantId, limit: 200 }),
      listarVeiculos({ tenantId: rede.tenantId, limit: 200 }),
    ]).then(([bl, mo, pa, ve]) => { setBloqueios(bl); setMotoristas(mo.data); setPassageiros(pa.data); setVeiculos(ve.data); });
  }, [rede.tenantId]);

  const filtrados = useMemo(() => bloqueios.filter((b) => {
    if (filtroAlvo && b.alvoTipo !== filtroAlvo) return false;
    if (filtroAtivo === "ATIVOS" && !b.ativo) return false;
    if (filtroAtivo === "ENCERRADOS" && b.ativo) return false;
    return true;
  }), [bloqueios, filtroAlvo, filtroAtivo]);

  const abrirNovo = () => { setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };

  const opcoesAlvo = form.alvoTipo === "MOTORISTA" ? motoristas.map((m) => ({ id: m.id, nome: m.name }))
    : form.alvoTipo === "PASSAGEIRO" ? passageiros.map((p) => ({ id: p.id, nome: p.name }))
    : form.alvoTipo === "VEICULO" ? veiculos.map((v) => ({ id: v.id, nome: `${v.marca} ${v.modelo} — ${v.placa}` }))
    : [];

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId) return;
    const usaLista = form.alvoTipo === "MOTORISTA" || form.alvoTipo === "PASSAGEIRO" || form.alvoTipo === "VEICULO";
    const alvoNome = usaLista ? (opcoesAlvo.find((o) => o.id === form.alvoId)?.nome ?? "") : form.alvoNomeLivre;
    if (usaLista && !form.alvoId) return;
    if (!usaLista && !form.alvoNomeLivre.trim()) return;
    setSalvando(true);

    if (form.alvoTipo === "MOTORISTA") await bloquearMotorista(form.alvoId, `${MOTIVOS_BLOQUEIO.find((m) => m.value === form.motivo)?.label}: ${form.observacoes}`);
    if (form.alvoTipo === "PASSAGEIRO") await bloquearPassageiro(form.alvoId, `${MOTIVOS_BLOQUEIO.find((m) => m.value === form.motivo)?.label}: ${form.observacoes}`);
    if (form.alvoTipo === "VEICULO") await bloquearVeiculo(form.alvoId, `${MOTIVOS_BLOQUEIO.find((m) => m.value === form.motivo)?.label}: ${form.observacoes}`);

    await bloqueiosService.create({
      // Falso positivo do React Compiler: `salvar` só roda no onClick do botão
      // "Bloquear" (nunca no render); o timestamp é o id do alvo livre no clique.
      // eslint-disable-next-line react-hooks/purity
      tenantId, alvoTipo: form.alvoTipo, alvoId: usaLista ? form.alvoId : `livre-${Date.now()}`, alvoNome,
      motivo: form.motivo, observacoes: form.observacoes, criadoPor: user?.name ?? "Sistema",
    });
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const desbloquear = async (b: Bloqueio) => {
    if (b.alvoTipo === "MOTORISTA") await ativarMotorista(b.alvoId).catch(() => null);
    if (b.alvoTipo === "PASSAGEIRO") await ativarPassageiro(b.alvoId).catch(() => null);
    if (b.alvoTipo === "VEICULO") await ativarVeiculo(b.alvoId).catch(() => null);
    await bloqueiosService.desbloquear(b.id, user?.name ?? "Sistema");
    carregar();
  };

  const exportar = () => {
    const header = ["Alvo", "Tipo", "Motivo", "Ativo", "Criado em"];
    const rows = filtrados.map((b) => [b.alvoNome, ALVOS_BLOQUEIO.find((a) => a.value === b.alvoTipo)?.label ?? b.alvoTipo, MOTIVOS_BLOQUEIO.find((m) => m.value === b.motivo)?.label ?? b.motivo, b.ativo ? "Sim" : "Não", b.criadoEm]);
    exportarCsv("bloqueios-seguranca", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <SegurancaPageHeader
        title="Bloqueios"
        subtitle="Central única de bloqueios de motoristas, passageiros, veículos, categorias e usuários internos."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-500"><Plus size={16} /> Novo Bloqueio</button>}
      />
      <SegurancaTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Tipo de Alvo</label>
          <select value={filtroAlvo} onChange={(e) => setFiltroAlvo(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            {ALVOS_BLOQUEIO.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Situação</label>
          <select value={filtroAtivo} onChange={(e) => setFiltroAtivo(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="ATIVOS">Ativos</option>
            <option value="ENCERRADOS">Encerrados</option>
            <option value="TODOS">Todos</option>
          </select>
        </div>
        <button onClick={exportar} className="ml-auto rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800">Exportar</button>
      </div>

      <SectionCard title="Bloqueios" description={`${filtrados.length} registro(s) encontrado(s).`} accent="#F97316">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Alvo</th>
                <th className="px-4 py-2.5">Tipo</th>
                <th className="px-4 py-2.5">Motivo</th>
                <th className="px-4 py-2.5">Criado em</th>
                <th className="px-4 py-2.5">Situação</th>
                <th className="px-4 py-2.5">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtrados.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhum bloqueio registrado.</td></tr>
              ) : filtrados.map((b) => (
                <tr key={b.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{b.alvoNome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{ALVOS_BLOQUEIO.find((a) => a.value === b.alvoTipo)?.label}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{MOTIVOS_BLOQUEIO.find((m) => m.value === b.motivo)?.label}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(b.criadoEm)}</td>
                  <td className="px-4 py-2.5 align-middle">
                    {b.ativo ? <span className="inline-flex rounded-full border border-red-800/40 bg-red-500/10 px-2.5 py-0.5 text-xs font-semibold text-red-300">Ativo</span> : <span className="inline-flex rounded-full border border-emerald-800/40 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">Encerrado</span>}
                  </td>
                  <td className="px-4 py-2.5 align-middle">
                    {b.ativo && (
                      <button title="Desbloquear" onClick={() => void desbloquear(b)} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1 text-xs font-semibold text-neutral-300 transition hover:border-emerald-600 hover:text-emerald-300"><Unlock size={13} /> Desbloquear</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>Novo Bloqueio</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo de Alvo</label>
              <select value={form.alvoTipo} onChange={(e) => setForm({ ...form, alvoTipo: e.target.value as AlvoBloqueio, alvoId: "", alvoNomeLivre: "" })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {ALVOS_BLOQUEIO.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>
            </div>
            {opcoesAlvo.length > 0 ? (
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Selecionar</label>
                <select value={form.alvoId} onChange={(e) => setForm({ ...form, alvoId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  <option value="">Selecione...</option>
                  {opcoesAlvo.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
                </select>
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome / Identificação</label>
                <input value={form.alvoNomeLivre} onChange={(e) => setForm({ ...form, alvoNomeLivre: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
            )}
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Motivo</label>
              <select value={form.motivo} onChange={(e) => setForm({ ...form, motivo: e.target.value as MotivoBloqueio })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {MOTIVOS_BLOQUEIO.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Observações</label>
              <textarea rows={3} value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={salvando} onClick={() => void salvar()} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 transition disabled:opacity-50">{salvando ? "Salvando..." : "Bloquear"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default BloqueiosPage;
