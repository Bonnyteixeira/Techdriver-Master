import React, { useEffect, useState } from "react";
import { GraduationCap, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { Switch } from "../../../../components/ui/switch";
import { Curso, cursosService, FormatoCurso, StatusItem } from "../../../../services/marketplace-mock.service";
import { MarketplacePageHeader, MarketplaceTopNav, SectionCard, StatusItemBadge, TenantSelectField } from "../../components/shared";

const FORMATOS: { value: FormatoCurso; label: string }[] = [
  { value: "PRESENCIAL", label: "Presencial" }, { value: "ONLINE", label: "Online" }, { value: "HIBRIDO", label: "Híbrido" },
];

const FORM_VAZIO = { tenantId: "", titulo: "", categoria: "", instrutor: "", descricao: "", cargaHorariaHoras: 4, certificado: true, formato: "ONLINE" as FormatoCurso, status: "ATIVO" as StatusItem };

const CursosPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [cursos, setCursos] = useState<Curso[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<Curso | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    cursosService.list(rede.tenantId).then(setCursos).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const abrirNovo = () => { setEditando(null); setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };
  const abrirEdicao = (c: Curso) => {
    setEditando(c);
    setForm({ tenantId: c.tenantId, titulo: c.titulo, categoria: c.categoria, instrutor: c.instrutor, descricao: c.descricao, cargaHorariaHoras: c.cargaHorariaHoras, certificado: c.certificado, formato: c.formato, status: c.status });
    setModalAberto(true);
  };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.titulo.trim()) return;
    setSalvando(true);
    const payload = { tenantId, titulo: form.titulo, categoria: form.categoria, instrutor: form.instrutor, descricao: form.descricao, cargaHorariaHoras: Number(form.cargaHorariaHoras) || 0, certificado: form.certificado, formato: form.formato, status: form.status };
    if (editando) await cursosService.update(editando.id, payload, user?.name ?? "Sistema");
    else await cursosService.create(payload, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const remover = async (c: Curso) => { await cursosService.remove(c.id, user?.name ?? "Sistema"); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketplacePageHeader
        title="Cursos & Treinamentos"
        subtitle="Capacitação para motoristas, funcionários e parceiros."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Curso</button>}
      />
      <MarketplaceTopNav />
      <RedeVisaoBar />

      <SectionCard title="Cursos" description={`${cursos.length} curso(s) cadastrado(s).`} accent="#22C55E">
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : cursos.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-400">Nenhum curso cadastrado.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {cursos.map((c) => (
              <div key={c.id} className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <GraduationCap size={16} className="text-purple-400" />
                    <p className="font-semibold text-white">{c.titulo}</p>
                  </div>
                  <StatusItemBadge status={c.status} />
                </div>
                <p className="mt-1 text-xs text-neutral-500">{c.categoria} · {FORMATOS.find((f) => f.value === c.formato)?.label}</p>
                <p className="mt-2 text-xs text-neutral-400">{c.descricao}</p>
                <div className="mt-2 space-y-0.5 text-xs text-neutral-500">
                  <p>Instrutor: {c.instrutor}</p>
                  <p>Carga Horária: {c.cargaHorariaHoras}h {c.certificado && "· Com certificado"}</p>
                </div>
                <div className="mt-3 flex justify-end gap-1.5">
                  <button onClick={() => abrirEdicao(c)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                  <button onClick={() => void remover(c)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-red-600 hover:text-red-300"><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editando ? "Editar Curso" : "Novo Curso"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="sm:col-span-2 space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Título</label><input value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Categoria</label><input value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Instrutor</label><input value={form.instrutor} onChange={(e) => setForm({ ...form, instrutor: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="sm:col-span-2 space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Descrição</label><textarea rows={2} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Carga Horária (h)</label><input type="number" min={1} value={form.cargaHorariaHoras} onChange={(e) => setForm({ ...form, cargaHorariaHoras: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Formato</label>
              <select value={form.formato} onChange={(e) => setForm({ ...form, formato: e.target.value as FormatoCurso })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                {FORMATOS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StatusItem })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                <option value="ATIVO">Ativo</option>
                <option value="INATIVO">Inativo</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm text-neutral-300">
              <Switch checked={form.certificado} onCheckedChange={(v) => setForm({ ...form, certificado: v })} /> Emite Certificado
            </label>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.titulo.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : editando ? "Salvar Alterações" : "Criar Curso"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CursosPage;
