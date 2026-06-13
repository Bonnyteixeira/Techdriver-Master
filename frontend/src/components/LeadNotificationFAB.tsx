import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { X, ArrowRight, ExternalLink } from "lucide-react";
import { useAdminNotifications, NotificationLead } from "../hooks/useAdminNotifications";

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "agora mesmo";
  if (min < 60) return `${min}min atrás`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h atrás`;
  return `${Math.floor(h / 24)}d atrás`;
}

function isWhiteLabel(lead: NotificationLead) {
  return lead.interest?.toLowerCase().includes("white-label") ||
    lead.interest?.toLowerCase().includes("marca própria");
}

function getLeadMeta(lead: NotificationLead) {
  if (lead.type === "FRANCHISE")
    return { label: "Franquia", gradient: "from-amber-500 to-orange-600", dot: "bg-amber-400" };
  if (isWhiteLabel(lead))
    return { label: "White Label", gradient: "from-purple-500 to-violet-700", dot: "bg-purple-400" };
  return { label: "Contato", gradient: "from-sky-500 to-blue-600", dot: "bg-sky-400" };
}

function initials(name: string) {
  return name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}

export const LeadNotificationFAB: React.FC = () => {
  const navigate = useNavigate();
  const { allLeads, newLeads, markLeadsSeen } = useAdminNotifications();
  const [open, setOpen] = useState(false);
  const [showTooltip, setShowTooltip] = useState(false);

  const count = newLeads.length;
  const hasNew = count > 0;
  const displayLeads = hasNew ? newLeads.slice(0, 5) : allLeads.slice(0, 5);

  const handleOpen = () => { setOpen((v) => !v); setShowTooltip(false); };

  const goToLeads = () => { markLeadsSeen(); setOpen(false); navigate("/leads"); };

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-4 select-none pointer-events-none">

      {/* ── MINI-PANEL ── */}
      <div className={`transition-all duration-300 origin-bottom-right ${open ? "opacity-100 scale-100 translate-y-0 pointer-events-auto" : "opacity-0 scale-95 translate-y-3 pointer-events-none"}`}>
        <div className="w-[340px] rounded-2xl overflow-hidden shadow-[0_20px_60px_rgba(0,0,0,0.7)] border border-white/10 bg-neutral-900/95 backdrop-blur-xl">

          {/* Header */}
          <div className="relative px-4 py-3.5 flex items-center justify-between bg-gradient-to-r from-[#0055FF]/30 to-transparent border-b border-white/5">
            <div className="flex items-center gap-2.5">
              {hasNew && (
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-blue-400" />
                </span>
              )}
              <span className="text-sm font-bold text-white tracking-tight">
                {hasNew ? `${count} novo${count > 1 ? "s" : ""} lead${count > 1 ? "s" : ""}` : "Leads recentes"}
              </span>
            </div>
            <div className="flex items-center gap-3">
              {hasNew && (
                <button onClick={markLeadsSeen} className="text-[11px] text-neutral-400 hover:text-blue-300 transition-colors">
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
            {displayLeads.length === 0 ? (
              <div className="py-8 text-center text-neutral-500 text-sm">Nenhum lead no momento</div>
            ) : (
              displayLeads.map((lead) => {
                const meta = getLeadMeta(lead);
                return (
                  <div key={lead.id} className="flex items-center gap-3 px-4 py-3 hover:bg-white/5 transition-colors">
                    <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${meta.gradient} flex items-center justify-center text-white text-xs font-bold shadow-md shrink-0`}>
                      {initials(lead.name)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-white truncate leading-tight">{lead.name}</p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dot} shrink-0`} />
                        <span className="text-xs text-neutral-400 truncate">
                          {meta.label}{lead.city ? ` · ${lead.city}${lead.state ? `/${lead.state}` : ""}` : ""}
                        </span>
                      </div>
                    </div>
                    <span className="text-[10px] text-neutral-600 shrink-0 ml-1">{timeAgo(lead.createdAt)}</span>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <button onClick={goToLeads} className="w-full flex items-center justify-center gap-2 py-3 text-xs font-bold uppercase tracking-widest text-neutral-400 hover:text-white border-t border-white/5 hover:bg-[#0055FF]/20 transition-all duration-200">
            <ExternalLink className="w-3.5 h-3.5" />
            Ver todos os leads
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ── FAB ── */}
      <div className="relative flex items-center gap-3 pointer-events-auto">

        {/* Tooltip */}
        <div className={`transition-all duration-200 ${showTooltip && !open ? "opacity-100 translate-x-0" : "opacity-0 translate-x-2 pointer-events-none"} bg-neutral-800 border border-neutral-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow-xl whitespace-nowrap`}>
          {hasNew ? `${count} lead${count > 1 ? "s" : ""} novo${count > 1 ? "s" : ""}` : "Leads do Site"}
        </div>

        {/* Sonar rings */}
        {hasNew && (
          <>
            <span className="absolute inset-0 rounded-full bg-blue-500 opacity-20" style={{ animation: "ping 2s cubic-bezier(0,0,0.2,1) infinite" }} />
            <span className="absolute -inset-2 rounded-full bg-blue-500 opacity-10" style={{ animation: "ping 2s cubic-bezier(0,0,0.2,1) infinite", animationDelay: "0.6s" }} />
            <span className="absolute -inset-4 rounded-full bg-blue-500 opacity-[0.05]" style={{ animation: "ping 2s cubic-bezier(0,0,0.2,1) infinite", animationDelay: "1.1s" }} />
          </>
        )}

        {/* Button */}
        <button
          onClick={handleOpen}
          onMouseEnter={() => setShowTooltip(true)}
          onMouseLeave={() => setShowTooltip(false)}
          className="relative w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 via-blue-700 to-[#003DCC] border border-blue-500/40 shadow-[0_0_0_1px_rgba(0,85,255,0.2),0_8px_32px_rgba(0,85,255,0.45)] hover:shadow-[0_0_0_1px_rgba(0,85,255,0.4),0_8px_40px_rgba(0,85,255,0.7)] hover:scale-110 active:scale-95 transition-all duration-300 ease-out flex items-center justify-center group"
        >
          <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6 transition-transform duration-300 group-hover:rotate-12">
            <circle cx="12" cy="12" r="8" stroke="white" strokeWidth="1.4" strokeOpacity="0.9" />
            <ellipse cx="12" cy="12" rx="4" ry="8" stroke="white" strokeWidth="1.4" strokeOpacity="0.6" />
            <line x1="4" y1="12" x2="20" y2="12" stroke="white" strokeWidth="1.4" strokeOpacity="0.6" />
            <line x1="5.5" y1="8" x2="18.5" y2="8" stroke="white" strokeWidth="1.4" strokeOpacity="0.4" />
            <line x1="5.5" y1="16" x2="18.5" y2="16" stroke="white" strokeWidth="1.4" strokeOpacity="0.4" />
            <path d="M17 4.5 A 8.5 8.5 0 0 1 19.5 7" stroke="#93c5fd" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.9" />
            <circle cx="19.5" cy="4.5" r="2" fill="#3b82f6" />
            <circle cx="19.5" cy="4.5" r="1" fill="white" />
          </svg>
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

export default LeadNotificationFAB;
