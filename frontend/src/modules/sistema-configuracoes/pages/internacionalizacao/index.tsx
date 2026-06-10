import { useState } from "react";
import { ArrowLeft, CheckCircle, Globe } from "lucide-react";
import { useNavigate } from "react-router-dom";

const Internacionalizacao = () => {
  const navigate = useNavigate();
  const [saved,    setSaved]    = useState(false);
  const [language, setLanguage] = useState("pt-BR");
  const [currency, setCurrency] = useState("BRL");
  const [timezone, setTimezone] = useState("America/Sao_Paulo");

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  const preview = () => {
    const date = new Date("2026-06-10T14:30:00");
    const formattedMoney = new Intl.NumberFormat(language, { style: "currency", currency }).format(1234.56);
    const formattedDate  = new Intl.DateTimeFormat(language, { timeZone: timezone, dateStyle: "long", timeStyle: "short" }).format(date);
    return { formattedMoney, formattedDate };
  };

  const { formattedMoney, formattedDate } = preview();

  return (
    <div className="space-y-6">
      <button
        onClick={() => navigate(-1)}
        className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm"
      >
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold text-white">Internacionalização</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Idioma, moeda e fuso horário por tenant — doc/17 §Fase 8
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* Configuração */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 space-y-5">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Globe size={16} className="text-[#5599FF]" /> Configuração de Locale
          </h2>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 font-medium">Idioma</label>
            <select
              value={language} onChange={(e) => setLanguage(e.target.value)}
              className="px-3 py-2 bg-neutral-800 text-white border border-neutral-700 rounded-lg text-sm focus:outline-none focus:border-[#0055FF]"
            >
              <option value="pt-BR">Português (Brasil)</option>
              <option value="en-US">English (United States)</option>
              <option value="es">Español</option>
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 font-medium">Moeda</label>
            <select
              value={currency} onChange={(e) => setCurrency(e.target.value)}
              className="px-3 py-2 bg-neutral-800 text-white border border-neutral-700 rounded-lg text-sm focus:outline-none focus:border-[#0055FF]"
            >
              <option value="BRL">BRL — Real Brasileiro</option>
              <option value="USD">USD — Dólar Americano</option>
              <option value="EUR">EUR — Euro</option>
              <option value="ARS">ARS — Peso Argentino</option>
              <option value="COP">COP — Peso Colombiano</option>
              <option value="MXN">MXN — Peso Mexicano</option>
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 font-medium">Fuso Horário (IANA)</label>
            <select
              value={timezone} onChange={(e) => setTimezone(e.target.value)}
              className="px-3 py-2 bg-neutral-800 text-white border border-neutral-700 rounded-lg text-sm focus:outline-none focus:border-[#0055FF]"
            >
              <option value="America/Sao_Paulo">America/Sao_Paulo (UTC-3)</option>
              <option value="America/New_York">America/New_York (UTC-5/-4)</option>
              <option value="America/Bogota">America/Bogota (UTC-5)</option>
              <option value="America/Mexico_City">America/Mexico_City (UTC-6/-5)</option>
              <option value="America/Buenos_Aires">America/Buenos_Aires (UTC-3)</option>
              <option value="Europe/Lisbon">Europe/Lisbon (UTC+0/+1)</option>
            </select>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              onClick={handleSave}
              className="px-5 py-2.5 bg-[#0055FF] text-white text-sm font-semibold rounded-xl border border-[#0047DD] hover:bg-[#1A6BFF] transition-all"
            >
              Salvar Locale
            </button>
            {saved && (
              <span className="flex items-center gap-1.5 text-emerald-400 text-sm font-medium">
                <CheckCircle size={15} /> Locale salvo!
              </span>
            )}
          </div>
        </div>

        {/* Preview */}
        <div className="bg-neutral-900 border border-[#0055FF]/30 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-semibold text-white">Pré-visualização</h2>

          <div className="space-y-3">
            <div className="bg-neutral-950 rounded-xl p-4">
              <p className="text-xs text-neutral-500 mb-1">Valor monetário formatado</p>
              <p className="text-2xl font-bold text-[#5599FF]">{formattedMoney}</p>
            </div>
            <div className="bg-neutral-950 rounded-xl p-4">
              <p className="text-xs text-neutral-500 mb-1">Data e hora formatadas</p>
              <p className="text-lg font-semibold text-white">{formattedDate}</p>
            </div>
            <div className="bg-neutral-950 rounded-xl p-4">
              <p className="text-xs text-neutral-500 mb-1">Configuração atual</p>
              <div className="space-y-1">
                <p className="text-xs text-neutral-400">Idioma: <span className="text-white font-mono">{language}</span></p>
                <p className="text-xs text-neutral-400">Moeda: <span className="text-white font-mono">{currency}</span></p>
                <p className="text-xs text-neutral-400">Fuso: <span className="text-white font-mono">{timezone}</span></p>
              </div>
            </div>
          </div>

          <p className="text-xs text-neutral-600">
            Padrão sem configuração: PT_BR / BRL / America/Sao_Paulo. Formato usa <span className="font-mono">Intl.NumberFormat</span> e <span className="font-mono">Intl.DateTimeFormat</span>.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Internacionalizacao;
