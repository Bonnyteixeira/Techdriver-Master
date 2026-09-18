import React from "react";
import { NavLink, Navigate, Outlet, useNavigate } from "react-router-dom";
import { Building2, FileText, Inbox, Package, Download, ShieldCheck, LayoutDashboard, BarChart3, LogOut } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { PortalProvider, usePortal } from "./PortalContext";

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

const NAV = [
  { to: "/portal-contabil", end: true, icon: LayoutDashboard, label: "Dashboard" },
  { to: "/portal-contabil/franquias", icon: Building2, label: "Minhas Franquias" },
  { to: "/portal-contabil/financeiro", icon: BarChart3, label: "Financeiro & Controladoria" },
  { to: "/portal-contabil/documentos", icon: FileText, label: "Documentos" },
  { to: "/portal-contabil/solicitacoes", icon: Inbox, label: "Solicitações" },
  { to: "/portal-contabil/pacotes", icon: Package, label: "Pacotes Contábeis" },
  { to: "/portal-contabil/exportacoes", icon: Download, label: "Exportações" },
  { to: "/portal-contabil/auditoria", icon: ShieldCheck, label: "Auditoria" },
];

const ContextoBanner: React.FC = () => {
  const { atual, franquias, selecionarFranquia, ano, mes, setPeriodo } = usePortal();
  const anos = [ano + 1, ano, ano - 1, ano - 2];
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-neutral-800 bg-neutral-900/60 px-6 py-3">
      <span className="text-xs uppercase tracking-wide text-neutral-500">Franquia atual</span>
      <select
        value={atual?.tenantId ?? ""}
        onChange={(e) => selecionarFranquia(e.target.value || null)}
        className="rounded-md border border-neutral-700 bg-neutral-950 px-3 py-1.5 text-sm text-white"
      >
        {franquias.length === 0 && <option value="">— nenhuma franquia autorizada —</option>}
        {franquias.map((f) => (
          <option key={f.tenantId} value={f.tenantId}>{f.nome}{f.cidade ? ` · ${f.cidade}/${f.estado}` : ""}</option>
        ))}
      </select>
      <span className="ml-2 text-xs uppercase tracking-wide text-neutral-500">Período</span>
      <select value={mes} onChange={(e) => setPeriodo(ano, Number(e.target.value))} className="rounded-md border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-sm text-white">
        {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
      </select>
      <select value={ano} onChange={(e) => setPeriodo(Number(e.target.value), mes)} className="rounded-md border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-sm text-white">
        {anos.map((a) => <option key={a} value={a}>{a}</option>)}
      </select>
    </div>
  );
};

const Shell: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#0a0a0a] text-neutral-200">
      <aside className="flex w-64 flex-none flex-col border-r border-neutral-800 bg-neutral-950">
        <div className="border-b border-neutral-800 px-5 py-4">
          <p className="text-sm font-semibold text-white">Portal Contábil</p>
          <p className="mt-0.5 truncate text-xs text-neutral-500">{user?.name ?? user?.email}</p>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {NAV.map(({ to, end, icon: Icon, label }) => (
            <NavLink
              key={to} to={to} end={end}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold transition-all duration-200 ${isActive ? "bg-[#0055FF] text-white shadow-[0_0_14px_#3C82FFAA]" : "text-neutral-400 hover:bg-neutral-900 hover:text-white"}`}
            >
              <Icon size={16} /> {label}
            </NavLink>
          ))}
        </nav>
        <button onClick={() => logout().then(() => navigate("/login"))} className="m-3 flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-neutral-400 hover:bg-neutral-900 hover:text-white">
          <LogOut size={16} /> Sair
        </button>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <ContextoBanner />
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

// GATE 7.2 · §46 — segurança VISUAL apenas. O backend é a autoridade: um
// CONTADOR que forçar uma rota do Painel Master leva 403 de qualquer forma.
const PortalContabilApp: React.FC = () => {
  const { user, isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <div className="grid h-screen place-items-center bg-[#0a0a0a]"><div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-600/30 border-t-blue-600" /></div>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  const role = String(user?.role ?? "");
  if (!["CONTADOR", "MASTER_ADMIN", "SUPER_ADMIN"].includes(role)) return <Navigate to="/" replace />;
  return (
    <PortalProvider>
      <Shell />
    </PortalProvider>
  );
};

export default PortalContabilApp;
