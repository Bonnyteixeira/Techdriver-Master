import React, { useEffect, useState } from "react";
import { CheckCircle2, Eye, EyeOff, RefreshCw, Save, XCircle } from "lucide-react";
import { settingsService } from "../../../../services/settings.service";
import { testWeatherKey } from "../../../../services/franchisees.service";
import { PlataformaPageHeader, PlataformaTopNav, SectionCard, ConfirmarSenhaModal } from "../../components/shared";

const Clima: React.FC = () => {
  const [chaveGlobal, setChaveGlobal] = useState("");
  const [chaveVisivel, setChaveVisivel] = useState(false);
  const [carregado, setCarregado] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);

  const [testando, setTestando] = useState(false);
  const [resultadoTeste, setResultadoTeste] = useState<{ valid: boolean; message: string } | null>(null);

  useEffect(() => {
    settingsService.getAll().then((s) => setChaveGlobal(s.WEATHER_API_KEY ?? "")).finally(() => setCarregado(true));
  }, []);

  const salvarChaveGlobal = async () => {
    setErroSalvar(null);
    try {
      await settingsService.update({ WEATHER_API_KEY: chaveGlobal.trim() });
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
      const resultado = await testWeatherKey(chaveGlobal.trim());
      setResultadoTeste(resultado);
    } catch {
      setResultadoTeste({ valid: false, message: "Não foi possível testar agora. Verifique a conexão com o backend." });
    } finally {
      setTestando(false);
    }
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <PlataformaPageHeader title="Clima" subtitle="Chave global da OpenWeatherMap — alimenta o Clima Operacional no Dashboard Urbano." />
      <PlataformaTopNav />

      <SectionCard title="Chave Global de API" description="Usada pela Central de Inteligência Urbana para exibir o clima da cidade no Dashboard Urbano.">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[280px] flex-1">
            <input
              type={chaveVisivel ? "text" : "password"}
              value={chaveGlobal}
              onChange={(e) => { setChaveGlobal(e.target.value); setResultadoTeste(null); }}
              placeholder={carregado ? "Cole a chave da API da OpenWeatherMap" : "Carregando..."}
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

      {confirmando && (
        <ConfirmarSenhaModal
          modulo="Clima"
          acao="Atualizou a chave de API de Clima (OpenWeatherMap)"
          onCancel={() => setConfirmando(false)}
          onConfirmed={() => { setConfirmando(false); void salvarChaveGlobal(); }}
        />
      )}
    </div>
  );
};

export default Clima;
