import React, { useEffect, useMemo, useState } from "react";
import { Download, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { fmtDateTime } from "../../../../lib/utils";
import { listarCorridas, Corrida } from "../../../../services/corridas.service";
import {
  Ocorrencia, ocorrenciasService, StatusOcorrencia, TIPOS_OCORRENCIA, TipoOcorrencia,
} from "../../../../services/seguranca-risco-mock.service";
import {
  exportarCsv, SectionCard, SegurancaPageHeader, SegurancaTopNav, StatusOcorrenciaBadge, TenantSelectField,
} from "../../components/shared";

const STATUS_OPCOES: { value: StatusOcorrencia; label: string }[] = [
  { value: "ABERTA", label: "Aberta" }, { value: "EM_ANALISE", label: "Em Análise" },
  { value: "EM_TRATATIVA", label: "Em Tratativa" }, { value: "RESOLVIDA", label: "Resolvida" }, { value: "ARQUIVADA", label: "Arquivada" },
];

const FORM_VAZIO = {
  tenantId: "", tipo: "OUTROS" as TipoOcorrencia, data: new Date().toISOString().slice(0, 10), hora: new Date().toTimeString().slice(0, 5),
  cidade: "", bairro: "", endereco: "", corridaId: "", motoristaId: "", passageiroId: "", categoriaCorrida: "",
  resumo: "", descricao: "", providencias: "", observacoes: "",
  fotos: "", audios: "", documentos: "", videos: "", boletim: "",
  status: "ABERTA" as StatusOcorrencia,
};

const OcorrenciasPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [ocorrencias, setOcorrencias] = useState<Ocorrencia[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [detalhe, setDetalhe] = useState<Ocorrencia | null>(null);

  const [filtroTipo, setFiltroTipo] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("");
  const [filtroCidade, setFiltroCidade] = useState("");

  const carregar = () => {
    setLoading(true);
    Promise.all([ocorrenciasService.list(rede.tenantId), listarCorridas({ tenantId: rede.tenantId, limit: 200 })])
      .then(([oc, co]) => { setOcorrencias(oc); setCorridas(co.data); })
      .finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const cidades = useMemo(() => Array.from(new Set(ocorrencias.map((o) => o.cidade).filter(Boolean))).sort(), [ocorrencias]);

  const filtradas = useMemo(() => ocorrencias.filter((o) => {
    if (filtroTipo && o.tipo !== filtroTipo) return false;
    if (filtroStatus && o.status !== filtroStatus) return false;
    if (filtroCidade && o.cidade !== filtroCidade) return false;
    return true;
  }), [ocorrencias, filtroTipo, filtroStatus, filtroCidade]);

  const abrirNovo = () => {
    setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" });
    setModalAberto(true);
  };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.resumo.trim()) return;
    setSalvando(true);
    const corrida = corridas.find((c) => c.id === form.corridaId);
    await ocorrenciasService.create({
      tenantId, tipo: form.tipo, data: form.data, hora: form.hora, cidade: form.cidade, bairro: form.bairro, endereco: form.endereco,
      corridaId: form.corridaId || null,
      motoristaId: form.motoristaId || corrida?.motoristaId || null,
      passageiroId: form.passageiroId || corrida?.passageiroId || null,
      categoriaCorrida: form.categoriaCorrida,
      lat: corrida?.origemLat ?? null, lng: corrida?.origemLng ?? null,
      resumo: form.resumo, descricao: form.descricao, providencias: form.providencias, observacoes: form.observacoes,
      anexos: {
        fotos: form.fotos.split("\n").map((s) => s.trim()).filter(Boolean),
        audios: form.audios.split("\n").map((s) => s.trim()).filter(Boolean),
        documentos: form.documentos.split("\n").map((s) => s.trim()).filter(Boolean),
        videos: form.videos.split("\n").map((s) => s.trim()).filter(Boolean),
        boletimOcorrencia: form.boletim.trim() || null,
      },
      status: form.status,
    }, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const mudarStatus = async (id: string, status: StatusOcorrencia) => {
    await ocorrenciasService.updateStatus(id, status, user?.name ?? "Sistema");
    carregar();
    setDetalhe((d) => (d && d.id === id ? { ...d, status } : d));
  };

  const exportar = () => {
    const header = ["Número", "Tipo", "Data", "Cidade", "Bairro", "Status", "Resumo"];
    const rows = filtradas.map((o) => [o.numero, TIPOS_OCORRENCIA.find((t) => t.value === o.tipo)?.label ?? o.tipo, o.data, o.cidade, o.bairro, o.status, o.resumo]);
    exportarCsv("ocorrencias-seguranca", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <SegurancaPageHeader
        title="Central de Ocorrências"
        subtitle="Cadastro completo de ocorrências operacionais da rede."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Ocorrência</button>
          </>
        }
      />
      <SegurancaTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Tipo</label>
          <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            {TIPOS_OCORRENCIA.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</label>
          <select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            {STATUS_OPCOES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Cidade</label>
          <select value={filtroCidade} onChange={(e) => setFiltroCidade(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {cidades.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      <SectionCard title="Ocorrências" description={`${filtradas.length} registro(s) encontrado(s).`} accent="#0055FF">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Número</th>
                <th className="px-4 py-2.5">Tipo</th>
                <th className="px-4 py-2.5">Data/Hora</th>
                <th className="px-4 py-2.5">Local</th>
                <th className="px-4 py-2.5">Resumo</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtradas.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhuma ocorrência registrada.</td></tr>
              ) : filtradas.map((o) => (
                <tr key={o.id} onClick={() => setDetalhe(o)} className="cursor-pointer border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{o.numero}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{TIPOS_OCORRENCIA.find((t) => t.value === o.tipo)?.label}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(o.createdAt)}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{o.bairro ? `${o.bairro}, ` : ""}{o.cidade}</td>
                  <td className="px-4 py-2.5 align-middle max-w-xs truncate text-neutral-300" title={o.resumo}>{o.resumo}</td>
                  <td className="px-4 py-2.5 align-middle"><StatusOcorrenciaBadge status={o.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>Nova Ocorrência</DialogTitle></DialogHeader>

          <div className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Dados Gerais</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo</label>
                  <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as TipoOcorrencia })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                    {TIPOS_OCORRENCIA.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data</label>
                  <input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Hora</label>
                  <input type="time" value={form.hora} onChange={(e) => setForm({ ...form, hora: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Cidade</label>
                  <input value={form.cidade} onChange={(e) => setForm({ ...form, cidade: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Bairro</label>
                  <input value={form.bairro} onChange={(e) => setForm({ ...form, bairro: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Endereço</label>
                  <input value={form.endereco} onChange={(e) => setForm({ ...form, endereco: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Corrida Relacionada</label>
                  <select value={form.corridaId} onChange={(e) => setForm({ ...form, corridaId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                    <option value="">Nenhuma</option>
                    {corridas.map((c) => <option key={c.id} value={c.id}>{c.origemEndereco} → {c.destinoEndereco}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria da Corrida</label>
                  <input value={form.categoriaCorrida} onChange={(e) => setForm({ ...form, categoriaCorrida: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Descrição</p>
              <div className="grid gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Resumo</label>
                  <input value={form.resumo} onChange={(e) => setForm({ ...form, resumo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição Completa</label>
                  <textarea rows={3} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Providências Tomadas</label>
                  <textarea rows={2} value={form.providencias} onChange={(e) => setForm({ ...form, providencias: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Observações</label>
                  <textarea rows={2} value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Anexos (uma URL por linha)</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Fotos</label>
                  <textarea rows={2} value={form.fotos} onChange={(e) => setForm({ ...form, fotos: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Áudios</label>
                  <textarea rows={2} value={form.audios} onChange={(e) => setForm({ ...form, audios: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Documentos</label>
                  <textarea rows={2} value={form.documentos} onChange={(e) => setForm({ ...form, documentos: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Vídeos</label>
                  <textarea rows={2} value={form.videos} onChange={(e) => setForm({ ...form, videos: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Boletim de Ocorrência (nº/link)</label>
                  <input value={form.boletim} onChange={(e) => setForm({ ...form, boletim: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Status</p>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StatusOcorrencia })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500 sm:w-64">
                {STATUS_OPCOES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
          </div>

          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.resumo.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : "Registrar Ocorrência"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!detalhe} onOpenChange={(v) => { if (!v) setDetalhe(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Ocorrência {detalhe?.numero}</DialogTitle></DialogHeader>
          {detalhe && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Tipo</p>
                  <p className="text-neutral-200">{TIPOS_OCORRENCIA.find((t) => t.value === detalhe.tipo)?.label}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Data/Hora</p>
                  <p className="text-neutral-200">{fmtDateTime(detalhe.createdAt)}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Local</p>
                  <p className="text-neutral-200">{detalhe.endereco ? `${detalhe.endereco}, ` : ""}{detalhe.bairro ? `${detalhe.bairro}, ` : ""}{detalhe.cidade}</p>
                </div>
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Resumo</p>
                <p className="text-neutral-200">{detalhe.resumo}</p>
              </div>
              {detalhe.descricao && (
                <div>
                  <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Descrição</p>
                  <p className="text-neutral-300">{detalhe.descricao}</p>
                </div>
              )}
              {detalhe.providencias && (
                <div>
                  <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Providências</p>
                  <p className="text-neutral-300">{detalhe.providencias}</p>
                </div>
              )}
              <div className="space-y-1.5 border-t border-neutral-800 pt-3">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
                <select value={detalhe.status} onChange={(e) => void mudarStatus(detalhe.id, e.target.value as StatusOcorrencia)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  {STATUS_OPCOES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
            </div>
          )}
          <DialogFooter>
            <button type="button" onClick={() => setDetalhe(null)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Fechar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default OcorrenciasPage;
