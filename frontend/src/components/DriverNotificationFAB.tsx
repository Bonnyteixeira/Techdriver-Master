import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { X, ArrowRight, CheckCircle, Clock } from "lucide-react";
import { useAdminNotifications, NotificationDriver } from "../hooks/useAdminNotifications";

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "agora mesmo";
  if (min < 60) return `${min}min atrás`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h atrás`;
  return `${Math.floor(h / 24)}d atrás`;
}

function initials(name: string) {
  return name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}

const SteeringWheelIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className}>
    <circle cx="12" cy="12" r="8.5" stroke="white" strokeWidth="1.5" strokeOpacity="0.9" />
    <circle cx="12" cy="12" r="2.2" stroke="white" strokeWidth="1.5" />
    <line x1="12" y1="9.8" x2="12" y2="3.5" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
    <line x1="13.9" y1="13.1" x2="19.9" y2="16.5" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
    <line x1="10.1" y1="13.1" x2="4.1" y2="16.5" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
    <circle cx="19" cy="5" r="2.5" fill="#fbbf24" />
    <circle cx="19" cy="5" r="1.2" fill="white" />
  </svg>
);

export const DriverNotificationFAB: React.FC = () => {
  const navigate = useNavigate();
  const { pendingDrivers, newDrivers, markDriversSeen } = useAdminNotifications();
  const [open, setOpen] = useState(false);
  const [showTooltip, setShowTooltip] = useState(false);

  const count = newDrivers.length;
  const hasNew = count > 0;
  const displayList = hasNew ? newDrivers.slice(0, 5) : pendingDrivers.slice(0, 5);

  const handleOpen = () => { setOpen((v) => !v); setShowTooltip(false); };

  const goToMotoristas = () => { markDriversSeen(); setOpen(false); navigate("/motoristas"); };

  return (
    <div className="fixed bottom-24 right-6 z-50 flex flex-col items-end gap-4 select-none pointer-events-none">

      {/* ── MINI-PANEL ── */}
      <div className={`transition-all duration-300 origin-bottom-right ${open ? "opacity-100 scale-100 translate-y-0 pointer-events-auto" : "opacity-0 scale-95 translate-y-3 pointer-events-none"}`}>
        <div className="w-[340px] rounded-2xl overflow-hidden shadow-[0_20px_60px_rgba(0,0,0,0.7)] border border-white/10 bg-neutral-900/95 backdrop-blur-xl">

          {/* Header */}
          <div className="relative px-4 py-3.5 flex items-center justify-between bg-gradient-to-r from-amber-600/30 to-transparent border-b border-white/5">
            <div className="flex items-center gap-2.5">
              {hasNew && (
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-400" />
                </span>
              )}
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-sm font-bold text-white tracking-tight">
                {hasNew ? `${count} motorista${count > 1 ? "s" : ""} aguardando` : "Motoristas pendentes"}
              </span>
            </div>
            <div className="flex items-center gap-3">
              {hasNew && (
                <button onClick={markDriversSeen} className="text-[11px] text-neutral-400 hover:text-amber-300 transition-colors">
                  marcar como visto
                </button>
              )}
              <button onClick={() => setOpen(false)} className="text-neutral-600 hover:text-white transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Lista */}
          <div className="max-h-[280px] overflow-y-auto overflow-x-hidden divide-y divide-white/5">
            {displayList.length === 0 ? (
              <div className="py-8 text-center">
                <CheckCircle className="w-8 h-8 text-green-500 mx-auto mb-2" />
                <p className="text-neutral-400 text-sm">Nenhum cadastro pendente</p>
              </div>
            ) : (
              displayList.map((driver: NotificationDriver) => (
                <div key={driver.id} className="flex items-center gap-3 px-4 py-3 hover:bg-white/5 transition-colors">
                  <div className="relative shrink-0">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white text-xs font-bold shadow-md">
                      {initials(driver.name)}
                    </div>
                    <span className="absolute -bottom-1 -right-1 w-4 h-4 bg-amber-400 rounded-full border-2 border-neutral-900 flex items-center justify-center">
                      <Clock className="w-2 h-2 text-neutral-900" />
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-white truncate leading-tight">{driver.name}</p>
                    <p className="text-xs text-neutral-400 truncate mt-0.5">
                      {driver.phone ?? "—"}
                      {driver.city ? ` · ${driver.city}${driver.state ? `/${driver.state}` : ""}` : ""}
                    </p>
                    {driver.cnhCategory && (
                      <span className="inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-neutral-800 text-neutral-400 border border-neutral-700">
                        CNH {driver.cnhCategory}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-neutral-600 shrink-0 ml-1">{timeAgo(driver.createdAt)}</span>
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          <button onClick={goToMotoristas} className="w-full flex items-center justify-center gap-2 py-3 text-xs font-bold uppercase tracking-widest text-neutral-400 hover:text-white border-t border-white/5 hover:bg-amber-600/20 transition-all duration-200">
            <CheckCircle className="w-3.5 h-3.5" />
            Analisar cadastros
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ── FAB ── */}
      <div className="relative flex items-center gap-3 pointer-events-auto">

        {/* Tooltip */}
        <div className={`transition-all duration-200 ${showTooltip && !open ? "opacity-100 translate-x-0" : "opacity-0 translate-x-2 pointer-events-none"} bg-neutral-800 border border-neutral-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow-xl whitespace-nowrap`}>
          {hasNew ? `${count} motorista${count > 1 ? "s" : ""} aguardando aprovação` : "Cadastros de motoristas"}
        </div>

        {/* Sonar rings */}
        {hasNew && (
          <>
            <span className="absolute inset-0 rounded-full bg-amber-500 opacity-20" style={{ animation: "ping 2s cubic-bezier(0,0,0.2,1) infinite" }} />
            <span className="absolute -inset-2 rounded-full bg-amber-500 opacity-10" style={{ animation: "ping 2s cubic-bezier(0,0,0.2,1) infinite", animationDelay: "0.6s" }} />
            <span className="absolute -inset-4 rounded-full bg-amber-500 opacity-[0.05]" style={{ animation: "ping 2s cubic-bezier(0,0,0.2,1) infinite", animationDelay: "1.1s" }} />
          </>
        )}

        {/* Button */}
        <button
          onClick={handleOpen}
          onMouseEnter={() => setShowTooltip(true)}
          onMouseLeave={() => setShowTooltip(false)}
          className="relative w-14 h-14 rounded-full bg-gradient-to-br from-amber-500 via-orange-600 to-amber-800 border border-amber-400/40 shadow-[0_0_0_1px_rgba(251,191,36,0.2),0_8px_32px_rgba(234,88,12,0.45)] hover:shadow-[0_0_0_1px_rgba(251,191,36,0.4),0_8px_40px_rgba(234,88,12,0.7)] hover:scale-110 active:scale-95 transition-all duration-300 ease-out flex items-center justify-center group"
        >
          <SteeringWheelIcon className="w-6 h-6 transition-transform duration-500 group-hover:rotate-45" />
          {hasNew && (
            <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 bg-red-500 border-2 border-[#0a0a0a] text-white text-[10px] font-black rounded-full flex items-center justify-center shadow-lg animate-bounce" style={{ animationDuration: "1s", animationIterationCount: 3 }}>
              {count > 9 ? "9+" : count}
            </span>
          )}
        </button>
      </div>
    </div>
  );
};

export default DriverNotificationFAB;
