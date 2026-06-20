import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Globe, Plus, CheckCircle, XCircle, Clock } from "lucide-react";

const TopNav = ({ pathname, navigate }: { pathname: string; navigate: (p: string) => void }) => {
  const buttons = [
    { label: "Logos",    path: "/sistema-configuracoes/personalizacao-white-label/logos" },
    { label: "Cores",    path: "/sistema-configuracoes/personalizacao-white-label/cores" },
    { label: "Domínios", path: "/sistema-configuracoes/personalizacao-white-label/dominios" },
  ];
  return (
    <div className="flex flex-wrap gap-3 mb-8">
      {buttons.map(btn => (
        <button key={btn.path} onClick={() => navigate(btn.path)} className={`px-5 py-2 rounded-lg font-semibold text-sm transition-all ${pathname === btn.path || pathname.startsWith(btn.path + "/") ? "bg-[#0055FF] text-white shadow-md border border-[#1A6BFF]" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700 border border-neutral-700"}`}>{btn.label}</button>
      ))}
    </div>
  );
};

type StatusDom = "ATIVO" | "PENDENTE" | "ERRO";

interface Dominio {
  id: string;
  dominio: string;
  tipo: "PRINCIPAL" | "WHITE_LABEL" | "FRANQUIA";
  ssl: boolean;
  status: StatusDom;
  tenant?: string;
  cadastradoEm: string;
}

const dominios: Dominio[] = [
  { id: "dom-1", dominio: "admin.techdriver.com.br",            tipo: "PRINCIPAL",   ssl: true,  status: "ATIVO",    tenant: undefined,      cadastradoEm: "01/01/2026" },
  { id: "dom-2", dominio: "app.techdriver.com.br",              tipo: "PRINCIPAL",   ssl: true,  status: "ATIVO",    tenant: undefined,      cadastradoEm: "01/01/2026" },
  { id: "dom-3", dominio: "admin.corridas-bh.com.br",          tipo: "WHITE_LABEL", ssl: true,  status: "ATIVO",    tenant: "CAT-001",      cadastradoEm: "15/02/2026" },
  { id: "dom-4", dominio: "franqueado.catbusca-sp.com.br",     tipo: "FRANQUIA",    ssl: false, status: "PENDENTE", tenant: "CAT-002",      cadastradoEm: "10/06/2026" },
  { id: "dom-5", dominio: "painel.mototaxi-recife.com.br",     tipo: "WHITE_LABEL", ssl: false, status: "ERRO",     tenant: "CAT-003",      cadastradoEm: "05/05/2026" },
];

const statusCfg: Record<StatusDom, { icon: React.ReactNode; cls: string }> = {
  ATIVO:    { icon: <CheckCircle size={11} />, cls: "text-green-400 bg-green-900/20 border-green-800/40" },
  PENDENTE: { icon: <Clock size={11} />,       cls: "text-amber-400 bg-amber-900/20 border-amber-800/40" },
  ERRO:     { icon: <XCircle size={11} />,     cls: "text-red-400 bg-red-900/20 border-red-800/40" },
};

const tipoCls: Record<string, string> = {
  PRINCIPAL:   "text-blue-400 bg-blue-900/20 border-blue-800/40",
  WHITE_LABEL: "text-purple-400 bg-purple-900/20 border-purple-800/40",
  FRANQUIA:    "text-amber-400 bg-amber-900/20 border-amber-800/40",
};

const Dominios: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [novoDominio, setNovoDominio] = useState("");

  const comErro   = dominios.filter(d => d.status === "ERRO").length;
  const pendentes = dominios.filter(d => d.status === "PENDENTE").length;

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"><ArrowLeft size={22} /><span className="text-sm font-medium">Voltar</span></button>
      <h1 className="text-3xl font-bold mb-2">Personalização — Domínios</h1>
      <p className="text-neutral-400 text-sm mb-8">Gerencie domínios e subdomínios de toda a plataforma, franquias e clientes white label.</p>
      <TopNav pathname={pathname} navigate={navigate} />

      {(comErro > 0 || pendentes > 0) && (
        <div className="mb-6 flex flex-col gap-2">
          {comErro > 0 && <div className="bg-red-900/20 border border-red-800/50 rounded-xl px-4 py-3 flex items-center gap-2 text-red-400 text-sm"><XCircle size={14} /> {comErro} domínio{comErro > 1 ? "s com erro de SSL/DNS" : " com erro de SSL/DNS"}.</div>}
          {pendentes > 0 && <div className="bg-amber-900/20 border border-amber-800/50 rounded-xl px-4 py-3 flex items-center gap-2 text-amber-400 text-sm"><Clock size={14} /> {pendentes} domínio{pendentes > 1 ? "s aguardando" : " aguardando"} propagação DNS.</div>}
        </div>
      )}

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 mb-6">
        <p className="text-xs text-neutral-400 mb-2 font-medium">Adicionar novo domínio</p>
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Globe size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input value={novoDominio} onChange={e => setNovoDominio(e.target.value)} placeholder="ex: painel.meuservico.com.br" className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 pl-9 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF]" />
          </div>
          <button disabled={!novoDominio.includes(".")} className="flex items-center gap-1.5 px-4 py-2.5 bg-[#0055FF] text-white rounded-lg text-sm font-medium hover:bg-[#1A6BFF] disabled:opacity-40 transition-all"><Plus size={14} /> Adicionar</button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Domínio</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Tipo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">SSL</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Tenant</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Cadastrado</th>
            </tr>
          </thead>
          <tbody>
            {dominios.map(d => {
              const sc = statusCfg[d.status];
              return (
                <tr key={d.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3"><code className="text-xs text-blue-400">{d.dominio}</code></td>
                  <td className="px-4 py-3"><span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${tipoCls[d.tipo]}`}>{d.tipo}</span></td>
                  <td className="px-4 py-3">{d.ssl ? <span className="text-green-400 text-xs">HTTPS ✓</span> : <span className="text-red-400 text-xs">HTTP ✗</span>}</td>
                  <td className="px-4 py-3 text-xs text-neutral-500 font-mono">{d.tenant ?? "—"}</td>
                  <td className="px-4 py-3"><span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${sc.cls}`}>{sc.icon}{d.status}</span></td>
                  <td className="px-4 py-3 text-xs text-neutral-500">{d.cadastradoEm}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Dominios;
