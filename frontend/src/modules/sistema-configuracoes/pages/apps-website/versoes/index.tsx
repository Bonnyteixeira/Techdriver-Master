import { useNavigate } from "react-router-dom";
import { ArrowLeft, Smartphone, Globe, CheckCircle, Clock, AlertTriangle } from "lucide-react";

type StatusVersao = "ATUAL" | "OBSOLETA" | "MINIMA_REQUERIDA";

interface Versao {
  id: string;
  plataforma: "iOS" | "Android" | "Web Admin" | "Web Passageiro";
  versao: string;
  build: string;
  dataLancamento: string;
  status: StatusVersao;
  notas: string;
  forcaAtualizacao: boolean;
}

const versoes: Versao[] = [
  { id: "v1", plataforma: "Android",        versao: "2.5.1", build: "1082", dataLancamento: "01/06/2026", status: "ATUAL",             notas: "Melhorias de performance no mapa e correção do bug de GPS.",     forcaAtualizacao: false },
  { id: "v2", plataforma: "iOS",            versao: "2.5.1", build: "205",  dataLancamento: "02/06/2026", status: "ATUAL",             notas: "Correção do crash ao abrir chat no iPhone 12.",                   forcaAtualizacao: false },
  { id: "v3", plataforma: "Android",        versao: "2.4.0", build: "1060", dataLancamento: "12/04/2026", status: "MINIMA_REQUERIDA",  notas: "Versão mínima suportada — abaixo desta, app bloqueia.",           forcaAtualizacao: true },
  { id: "v4", plataforma: "iOS",            versao: "2.3.0", build: "190",  dataLancamento: "08/03/2026", status: "MINIMA_REQUERIDA",  notas: "Versão mínima suportada — abaixo desta, app bloqueia.",           forcaAtualizacao: true },
  { id: "v5", plataforma: "Android",        versao: "2.3.5", build: "1041", dataLancamento: "25/03/2026", status: "OBSOLETA",          notas: "Não suportada. Usuários bloqueados e redirecionados para a store.",forcaAtualizacao: true },
  { id: "v6", plataforma: "Web Admin",      versao: "2.5.1", build: "—",    dataLancamento: "01/06/2026", status: "ATUAL",             notas: "Deploy automático via CI/CD.",                                     forcaAtualizacao: false },
  { id: "v7", plataforma: "Web Passageiro", versao: "2.5.0", build: "—",    dataLancamento: "15/05/2026", status: "ATUAL",             notas: "Versão web do app para passageiros sem app instalado.",            forcaAtualizacao: false },
];

const statusCfg: Record<StatusVersao, { icon: React.ReactNode; cls: string; label: string }> = {
  ATUAL:             { icon: <CheckCircle size={11} />,   cls: "text-green-400 bg-green-900/20 border-green-800/40",    label: "Atual" },
  OBSOLETA:          { icon: <AlertTriangle size={11} />, cls: "text-red-400 bg-red-900/20 border-red-800/40",          label: "Obsoleta" },
  MINIMA_REQUERIDA:  { icon: <Clock size={11} />,         cls: "text-amber-400 bg-amber-900/20 border-amber-800/40",    label: "Mínima" },
};

const plataformaIcon = (p: string) => {
  if (p === "iOS" || p === "Android") return <Smartphone size={13} className="text-neutral-400" />;
  return <Globe size={13} className="text-neutral-400" />;
};

const Versoes: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"><ArrowLeft size={22} /><span className="text-sm font-medium">Voltar</span></button>

      <h1 className="text-3xl font-bold mb-2">Gestão de Versões</h1>
      <p className="text-neutral-400 text-sm mb-8">Versões publicadas do app mobile e das plataformas web. Gerencie versões mínimas e obsoletas.</p>

      <div className="grid grid-cols-3 gap-4 mb-8">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4"><p className="text-xs text-neutral-400 mb-1">Versão Atual (Android)</p><p className="text-2xl font-bold text-green-400">2.5.1</p></div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4"><p className="text-xs text-neutral-400 mb-1">Versão Atual (iOS)</p><p className="text-2xl font-bold text-green-400">2.5.1</p></div>
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4"><p className="text-xs text-neutral-400 mb-1">Versões Obsoletas</p><p className="text-2xl font-bold text-red-400">{versoes.filter(v => v.status === "OBSOLETA").length}</p></div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Plataforma</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Versão</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Build</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Força Atualização</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Lançamento</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Notas</th>
            </tr>
          </thead>
          <tbody>
            {versoes.map(v => {
              const sc = statusCfg[v.status];
              return (
                <tr key={v.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3"><span className="flex items-center gap-1.5 text-sm">{plataformaIcon(v.plataforma)}{v.plataforma}</span></td>
                  <td className="px-4 py-3 font-mono font-bold">{v.versao}</td>
                  <td className="px-4 py-3 text-xs text-neutral-500 font-mono">{v.build}</td>
                  <td className="px-4 py-3"><span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${sc.cls}`}>{sc.icon}{sc.label}</span></td>
                  <td className="px-4 py-3">{v.forcaAtualizacao ? <span className="text-amber-400 text-xs font-semibold">Sim</span> : <span className="text-neutral-600 text-xs">Não</span>}</td>
                  <td className="px-4 py-3 text-xs text-neutral-500">{v.dataLancamento}</td>
                  <td className="px-4 py-3 text-xs text-neutral-400 max-w-xs truncate">{v.notas}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Versoes;
