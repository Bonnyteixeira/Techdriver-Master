import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Mail, MessageSquare, FileText, Search } from "lucide-react";

const TopNav = ({ pathname, navigate }: { pathname: string; navigate: (p: string) => void }) => {
  const buttons = [
    { label: "Integrações",      path: "/sistema-configuracoes/configuracoes-globais/integracoes" },
    { label: "Templates",        path: "/sistema-configuracoes/configuracoes-globais/templates" },
    { label: "Regras de Negócio",path: "/sistema-configuracoes/configuracoes-globais/regras-negocio" },
    { label: "Parametrizações",  path: "/sistema-configuracoes/configuracoes-globais/parametrizacoes" },
  ];
  return (
    <div className="flex flex-wrap gap-3 mb-8">
      {buttons.map(btn => (
        <button key={btn.path} onClick={() => navigate(btn.path)} className={`px-5 py-2 rounded-lg font-semibold text-sm transition-all ${pathname.startsWith(btn.path) ? "bg-[#0055FF] text-white shadow-md border border-[#1A6BFF]" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700 border border-neutral-700"}`}>{btn.label}</button>
      ))}
    </div>
  );
};

type CanalTemplate = "EMAIL" | "SMS" | "PUSH" | "WHATSAPP";

interface Template {
  id: string;
  nome: string;
  canal: CanalTemplate;
  assunto: string;
  variaveis: string[];
  ativo: boolean;
}

const templates: Template[] = [
  { id: "TPL-001", nome: "Boas-vindas Passageiro",       canal: "EMAIL",     assunto: "Bem-vindo ao TechDriver!",             variaveis: ["{{nome}}", "{{email}}"],                      ativo: true },
  { id: "TPL-002", nome: "Corrida Confirmada",           canal: "PUSH",      assunto: "Sua corrida está confirmada",           variaveis: ["{{motorista}}", "{{veiculo}}", "{{tempo}}"],  ativo: true },
  { id: "TPL-003", nome: "Código de Verificação SMS",    canal: "SMS",       assunto: "Código: {{codigo}}",                    variaveis: ["{{codigo}}", "{{validade}}"],                  ativo: true },
  { id: "TPL-004", nome: "Comprovante de Corrida",       canal: "EMAIL",     assunto: "Comprovante de corrida #{{id}}",        variaveis: ["{{valor}}", "{{origem}}", "{{destino}}"],     ativo: true },
  { id: "TPL-005", nome: "Alerta de Cancelamento",       canal: "PUSH",      assunto: "Corrida cancelada",                    variaveis: ["{{motivo}}"],                                 ativo: true },
  { id: "TPL-006", nome: "Boas-vindas Franqueado",       canal: "EMAIL",     assunto: "Conta TechDriver Franqueado ativada",  variaveis: ["{{nome}}", "{{cidade}}", "{{franquia_id}}", "{{link_acesso}}"], ativo: true },
  { id: "TPL-007", nome: "WhatsApp Suporte",             canal: "WHATSAPP",  assunto: "Olá, {{nome}}! Como podemos ajudar?",  variaveis: ["{{nome}}", "{{protocolo}}"],                  ativo: false },
];

const canalIcon: Record<CanalTemplate, React.ReactNode> = {
  EMAIL:    <Mail size={12} />,
  SMS:      <MessageSquare size={12} />,
  PUSH:     <MessageSquare size={12} />,
  WHATSAPP: <MessageSquare size={12} />,
};

const canalCls: Record<CanalTemplate, string> = {
  EMAIL:    "text-blue-400 bg-blue-900/20 border-blue-800/40",
  SMS:      "text-amber-400 bg-amber-900/20 border-amber-800/40",
  PUSH:     "text-purple-400 bg-purple-900/20 border-purple-800/40",
  WHATSAPP: "text-green-400 bg-green-900/20 border-green-800/40",
};

const ConfigGlobaisTemplates: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [busca, setBusca] = useState("");
  const [canal, setCanal] = useState<CanalTemplate | "">("");

  const filtrados = templates.filter(t =>
    (!busca || t.nome.toLowerCase().includes(busca.toLowerCase())) &&
    (!canal || t.canal === canal)
  );

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"><ArrowLeft size={22} /><span className="text-sm font-medium">Voltar</span></button>
      <h1 className="text-3xl font-bold mb-8">Configurações Globais — Templates</h1>
      <TopNav pathname={pathname} navigate={navigate} />

      <div className="flex items-center gap-3 mb-6 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar template..." className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 pl-9 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF]" />
        </div>
        {(["", "EMAIL", "SMS", "PUSH", "WHATSAPP"] as const).map(c => (
          <button key={c} onClick={() => setCanal(c)} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${canal === c ? "bg-[#0055FF] border-[#0055FF] text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>{c || "Todos"}</button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Template</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Canal</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Assunto / Conteúdo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Variáveis</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Ação</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map(t => (
              <tr key={t.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3"><p className="font-medium">{t.nome}</p><p className="text-xs text-neutral-600 font-mono">{t.id}</p></td>
                <td className="px-4 py-3"><span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${canalCls[t.canal]}`}>{canalIcon[t.canal]}{t.canal}</span></td>
                <td className="px-4 py-3 text-xs text-neutral-400 max-w-xs truncate">{t.assunto}</td>
                <td className="px-4 py-3"><div className="flex flex-wrap gap-1">{t.variaveis.map(v => <code key={v} className="px-1.5 py-0.5 bg-neutral-800 rounded text-xs text-blue-400">{v}</code>)}</div></td>
                <td className="px-4 py-3"><span className={t.ativo ? "text-green-400 text-xs font-semibold" : "text-neutral-500 text-xs"}>{t.ativo ? "Ativo" : "Inativo"}</span></td>
                <td className="px-4 py-3"><button className="px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded hover:bg-neutral-700 transition-all"><FileText size={10} className="inline mr-1" />Editar</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ConfigGlobaisTemplates;
