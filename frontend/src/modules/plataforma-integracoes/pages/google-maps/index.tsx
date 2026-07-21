import React, { useEffect, useState } from "react";
import { CheckCircle2, Eye, EyeOff, Plus, RefreshCw, Save, Trash2, XCircle } from "lucide-react";
import { settingsService } from "../../../../services/settings.service";
import { Input } from "../../../../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import { fmtDateTime } from "../../../../lib/utils";
import {
  apisGoogleMapsService, ApiGoogleMaps, APIS_GOOGLE_MAPS_SUPORTADAS, StatusApi,
} from "../../../../services/plataforma-integracoes-mock.service";
import { PlataformaPageHeader, PlataformaTopNav, SectionCard, ConfirmarSenhaModal } from "../../components/shared";

const STATUS_CFG: Record<StatusApi, string> = {
  ATIVO: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  INATIVO: "text-neutral-400 bg-neutral-800 border-neutral-700",
  ERRO: "text-red-300 bg-red-500/10 border-red-800/40",
};

const VAZIO = { nome: "", apiKey: "", descricao: "", status: "INATIVO" as StatusApi };

const GoogleMaps: React.FC = () => {
  const [chaveGlobal, setChaveGlobal] = useState("");
  const [chaveVisivel, setChaveVisivel] = useState(false);
  const [carregado, setCarregado] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  const [apis, setApis] = useState<ApiGoogleMaps[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(VAZIO);
  const [testando, setTestando] = useState<string | null>(null);

  useEffect(() => {
    settingsService.getAll().then((s) => setChaveGlobal(s.GOOGLE_MAPS_API_KEY ?? "")).finally(() => setCarregado(true));
    apisGoogleMapsService.list().then(setApis);
  }, []);

  const salvarChaveGlobal = async () => {
    await settingsService.update({ GOOGLE_MAPS_API_KEY: chaveGlobal.trim() });
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2000);
  };

  const criarApi = async () => {
    if (!form.nome.trim() || !form.apiKey.trim()) return;
    const nova = await apisGoogleMapsService.create(form);
    setApis((prev) => [...prev, nova]);
    setShowForm(false);
    setForm(VAZIO);
  };

  const testar = async (id: string) => {
    setTestando(id);
    const atualizada = await apisGoogleMapsService.testar(id);
    if (atualizada) setApis((prev) => prev.map((a) => (a.id === id ? atualizada : a)));
    setTestando(null);
  };

  const remover = async (id: string) => {
    if (!window.confirm("Remover esta API?")) return;
    await apisGoogleMapsService.remove(id);
    setApis((prev) => prev.filter((a) => a.id !== id));
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <PlataformaPageHeader title="Google Maps" subtitle="Gerenciamento das APIs Google utilizadas pela plataforma." />
      <PlataformaTopNav />

      <SectionCard title="Chave Global de API" description="Usada por Mapa de Calor, Central Operacional Live e demais recursos de mapa do painel.">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[280px] flex-1">
            <input
              type={chaveVisivel ? "text" : "password"}
              value={chaveGlobal}
              onChange={(e) => setChaveGlobal(e.target.value)}
              placeholder={carregado ? "Cole a chave da API do Google Maps" : "Carregando..."}
              disabled={!carregado}
              className="w-full rounded-lg border border-neutral-700 bg-neutral-800 py-2.5 pl-3.5 pr-10 font-mono text-sm text-white outline-none focus:border-[#0055FF] disabled:opacity-50"
            />
            <button type="button" onClick={() => setChaveVisivel((v) => !v)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white">
              {chaveVisivel ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          <button onClick={() => setConfirmando(true)} disabled={!carregado} className="flex items-center gap-2 rounded-xl bg-[#0055FF] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">
            <Save size={14} /> Salvar
          </button>
        </div>
        {salvo && <p className="mt-2 flex items-center gap-1 text-xs text-emerald-400"><CheckCircle2 size={12} /> Salvo com sucesso!</p>}
      </SectionCard>

      <SectionCard
        title="APIs Suportadas"
        description="Maps SDK Android/iOS, Places, Geocoding, Routes e Directions."
        actions={<button onClick={() => setShowForm((v) => !v)} className="flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Plus size={14} /> Nova API</button>}
      >
        {showForm && (
          <div className="mb-4 space-y-3 rounded-lg border border-neutral-800 bg-neutral-950/60 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-neutral-400">Nome da Integração</label>
                <Select value={form.nome} onValueChange={(v) => setForm((f) => ({ ...f, nome: v }))}>
                  <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent>
                    {APIS_GOOGLE_MAPS_SUPORTADAS.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <Input label="API Key" value={form.apiKey} onChange={(e) => setForm((f) => ({ ...f, apiKey: e.target.value }))} />
              <div className="sm:col-span-2"><Input label="Descrição" value={form.descricao} onChange={(e) => setForm((f) => ({ ...f, descricao: e.target.value }))} /></div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => void criarApi()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF]">Salvar</button>
              <button onClick={() => { setShowForm(false); setForm(VAZIO); }} className="rounded-lg border border-neutral-700 px-4 py-2 text-sm text-neutral-300 hover:bg-neutral-800">Cancelar</button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-3">Nome</th><th className="px-4 py-3">Descrição</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Último Teste</th><th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {apis.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-neutral-500">Nenhuma API cadastrada.</td></tr>
              ) : apis.map((a) => (
                <tr key={a.id} className="border-b border-neutral-800 hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 font-semibold text-white">{a.nome}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{a.descricao || "—"}</td>
                  <td className="px-4 py-2.5"><span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CFG[a.status]}`}>{a.status === "ATIVO" ? <CheckCircle2 size={11} /> : <XCircle size={11} />} {a.status}</span></td>
                  <td className="px-4 py-2.5 text-neutral-500">{a.ultimoTeste ? fmtDateTime(a.ultimoTeste) : "—"}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => void testar(a.id)} disabled={testando === a.id} className="flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1 text-xs text-neutral-300 hover:bg-neutral-700 disabled:opacity-50"><RefreshCw size={11} className={testando === a.id ? "animate-spin" : ""} /> Testar</button>
                      <button onClick={() => void remover(a.id)} className="rounded-lg p-1.5 text-neutral-500 hover:text-red-400"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {confirmando && (
        <ConfirmarSenhaModal
          modulo="Google Maps"
          acao="Atualizou a chave de API do Google Maps"
          onCancel={() => setConfirmando(false)}
          onConfirmed={() => { setConfirmando(false); void salvarChaveGlobal(); }}
        />
      )}
    </div>
  );
};

export default GoogleMaps;
