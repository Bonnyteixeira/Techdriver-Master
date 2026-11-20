import React, { useEffect, useState } from "react";
import { CheckCircle2, Eye, EyeOff, Loader2, RefreshCw, Save, XCircle } from "lucide-react";
import { settingsService } from "../../../../services/settings.service";
import { testGoogleMapsKey, testGoogleMapsApis } from "../../../../services/franchisees.service";
import type { GoogleMapsApiCheck } from "../../../../services/franchisees.service";
import { PlataformaPageHeader, PlataformaTopNav, SectionCard, ConfirmarSenhaModal } from "../../components/shared";
import { usePlataformaAcesso } from "../../../../hooks/useVisibilidadeModulos";

const GoogleMaps: React.FC = () => {
  const ehFranquia = !usePlataformaAcesso().todas;
  const [chaveGlobal, setChaveGlobal] = useState("");
  const [chaveVisivel, setChaveVisivel] = useState(false);
  const [carregado, setCarregado] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);

  const [testando, setTestando] = useState(false);
  const [resultadoTeste, setResultadoTeste] = useState<{ valid: boolean; message: string } | null>(null);

  const [testandoApis, setTestandoApis] = useState(false);
  const [resultadoApis, setResultadoApis] = useState<GoogleMapsApiCheck[] | null>(null);

  useEffect(() => {
    settingsService.getAll().then((s) => setChaveGlobal(s.GOOGLE_MAPS_API_KEY ?? "")).finally(() => setCarregado(true));
  }, []);

  const salvarChaveGlobal = async () => {
    setErroSalvar(null);
    try {
      await settingsService.update({ GOOGLE_MAPS_API_KEY: chaveGlobal.trim() });
      setSalvo(true);
      setTimeout(() => setSalvo(false), 2500);
    } catch (err: any) {
      setErroSalvar(err?.response?.data?.message || "Não foi possível salvar a chave. Verifique se o backend está rodando e tente novamente.");
    }
  };

  const testarConexao = async () => {
    setTestando(true);
    setResultadoTeste(null);
    try {
      const resultado = await testGoogleMapsKey(chaveGlobal.trim());
      setResultadoTeste(resultado);
    } catch {
      setResultadoTeste({ valid: false, message: "Não foi possível testar agora. Verifique a conexão com o backend." });
    } finally {
      setTestando(false);
    }
  };

  const testarApis = async () => {
    setTestandoApis(true);
    setResultadoApis(null);
    try {
      const resultado = await testGoogleMapsApis(chaveGlobal.trim());
      setResultadoApis(resultado);
    } catch {
      setResultadoApis(null);
    } finally {
      setTestandoApis(false);
    }
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <PlataformaPageHeader title="Google Maps" subtitle={ehFranquia ? "Chave própria desta franquia — substitui a chave padrão da Matriz nos mapas da sua operação." : "Chave global usada pelos mapas do Painel Master."} helpKey="plataforma_integracoes.google_maps" />
      <PlataformaTopNav />

      <SectionCard title="Chave Global de API" description="Usada por Mapa de Calor, Central Operacional Live, Cercas Geográficas e demais recursos de mapa do painel.">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[280px] flex-1">
            <input
              type={chaveVisivel ? "text" : "password"}
              value={chaveGlobal}
              onChange={(e) => { setChaveGlobal(e.target.value); setResultadoTeste(null); setResultadoApis(null); }}
              placeholder={carregado ? "Cole a chave da API do Google Maps" : "Carregando..."}
              disabled={!carregado}
              className="w-full rounded-lg border border-neutral-700 bg-neutral-800 py-2.5 pl-3.5 pr-10 font-mono text-sm text-white outline-none focus:border-[#0055FF] disabled:opacity-50"
            />
            <button type="button" onClick={() => setChaveVisivel((v) => !v)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white">
              {chaveVisivel ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          <button
            onClick={() => void testarConexao()}
            disabled={!carregado || !chaveGlobal.trim() || testando}
            className="flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800 disabled:opacity-50"
          >
            <RefreshCw size={14} className={testando ? "animate-spin" : ""} /> Testar Conexão
          </button>
          <button
            onClick={() => setConfirmando(true)}
            disabled={!carregado}
            className="flex items-center gap-2 rounded-xl bg-[#0055FF] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"
          >
            <Save size={14} /> Salvar
          </button>
        </div>

        {salvo && <p className="mt-2 flex items-center gap-1 text-xs text-emerald-400"><CheckCircle2 size={12} /> Salvo com sucesso!</p>}
        {erroSalvar && <p className="mt-2 flex items-center gap-1 text-xs text-red-400"><XCircle size={12} /> {erroSalvar}</p>}
        {resultadoTeste && (
          <p className={`mt-2 flex items-center gap-1 text-xs ${resultadoTeste.valid ? "text-emerald-400" : "text-red-400"}`}>
            {resultadoTeste.valid ? <CheckCircle2 size={12} /> : <XCircle size={12} />} {resultadoTeste.message}
          </p>
        )}
      </SectionCard>

      <SectionCard
        title="Testar APIs do Google"
        description="No Google Cloud, uma única chave habilita várias APIs — este teste chama de verdade cada uma delas com a chave acima. As marcadas 'Não aplicável' são SDKs nativos (Android/iOS) ou exigem OAuth em vez de API key, então não há como validá-las por esta chamada."
        actions={
          <button
            onClick={() => void testarApis()}
            disabled={!chaveGlobal.trim() || testandoApis}
            className="flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800 disabled:opacity-50"
          >
            {testandoApis ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Testar todas
          </button>
        }
      >
        {!resultadoApis && !testandoApis && (
          <p className="text-sm text-neutral-500">Clique em "Testar todas" para verificar as 18 APIs do Google Maps Platform com a chave configurada acima.</p>
        )}
        {testandoApis && (
          <p className="flex items-center gap-2 text-sm text-neutral-400"><Loader2 size={14} className="animate-spin" /> Testando contra a API real do Google...</p>
        )}
        {resultadoApis && (
          <div className="overflow-x-auto rounded-xl border border-neutral-800">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
                <tr>
                  <th className="px-4 py-3">API</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Detalhe</th>
                </tr>
              </thead>
              <tbody>
                {resultadoApis.map((api) => (
                  <tr key={api.name} className="border-b border-neutral-800 last:border-0">
                    <td className="px-4 py-2.5 font-semibold text-white">{api.name}</td>
                    <td className="px-4 py-2.5">
                      {api.status === "not_applicable" ? (
                        <span className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold text-neutral-400 bg-neutral-500/10 border-neutral-700/50">
                          Não aplicável
                        </span>
                      ) : (
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${api.status === "ok" ? "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" : "text-red-300 bg-red-500/10 border-red-800/40"}`}>
                          {api.status === "ok" ? <CheckCircle2 size={11} /> : <XCircle size={11} />} {api.status === "ok" ? "Habilitada" : "Erro"}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-neutral-400">{api.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-neutral-500">
          Se alguma API aparecer com erro, habilite-a no Google Cloud Console (APIs &amp; Services → Library) para o mesmo projeto dessa chave.
        </p>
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
