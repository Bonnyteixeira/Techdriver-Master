import React, { useEffect, useState } from "react";
import {
  Globe, UserPlus, Building2, RefreshCw, Filter,
  Smartphone, ChevronDown, ChevronUp, MapPin, Mail,
  Phone, Calendar, Tag, Banknote, Briefcase, FileText,
} from "lucide-react";
import api from "../../../services/api";

type LeadType = "CONTACT" | "FRANCHISE";
type LeadStatus = "NEW" | "CONTACTED" | "CONVERTED" | "DISCARDED";
type InterestFilter = "ALL" | "WHITE_LABEL" | "FRANCHISE_INTEREST" | "DRIVER" | "OTHER";

interface Lead {
  id: string;
  type: LeadType;
  status: LeadStatus;
  name: string;
  email: string;
  phone: string;
  city: string;
  state: string;
  interest?: string;
  capital?: string;
  experience?: string;
  about?: string;
  cep?: string;
  address?: string;
  number?: string;
  neighborhood?: string;
  createdAt: string;
}

const STATUS_LABEL: Record<LeadStatus, string> = {
  NEW: "Novo",
  CONTACTED: "Contactado",
  CONVERTED: "Convertido",
  DISCARDED: "Descartado",
};

const STATUS_COLOR: Record<LeadStatus, string> = {
  NEW: "bg-blue-500/20 text-blue-300 border-blue-500/30",
  CONTACTED: "bg-yellow-500/20 text-yellow-300 border-yellow-500/30",
  CONVERTED: "bg-green-500/20 text-green-300 border-green-500/30",
  DISCARDED: "bg-neutral-700 text-neutral-400 border-neutral-600",
};

const TYPE_LABEL: Record<LeadType, string> = {
  CONTACT: "Contato",
  FRANCHISE: "Franquia",
};

const TYPE_COLOR: Record<LeadType, string> = {
  CONTACT: "bg-sky-500/20 text-sky-300 border-sky-500/30",
  FRANCHISE: "bg-amber-500/20 text-amber-300 border-amber-500/30",
};

function isWhiteLabel(lead: Lead) {
  return (
    lead.interest?.toLowerCase().includes("white-label") ||
    lead.interest?.toLowerCase().includes("whitelabel") ||
    lead.interest?.toLowerCase().includes("marca própria")
  );
}

const INTEREST_FILTER_OPTIONS: { value: InterestFilter; label: string }[] = [
  { value: "ALL", label: "Todos os interesses" },
  { value: "WHITE_LABEL", label: "White Label" },
  { value: "FRANCHISE_INTEREST", label: "Franquia (contato)" },
  { value: "DRIVER", label: "Motorista" },
  { value: "OTHER", label: "Outros" },
];

function matchesInterestFilter(lead: Lead, filter: Exclude<InterestFilter, "ALL">): boolean {
  if (lead.type === "FRANCHISE") return false;
  const interest = (lead.interest || "").toLowerCase();
  if (filter === "WHITE_LABEL") return interest.includes("white-label") || interest.includes("marca própria");
  if (filter === "FRANCHISE_INTEREST") return interest.includes("franquia");
  if (filter === "DRIVER") return interest.includes("motorista");
  if (filter === "OTHER") return interest.includes("outros");
  return true;
}

function Detail({ icon, label, value }: { icon: React.ReactNode; label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div className="flex items-start gap-2">
      <span className="text-neutral-500 mt-0.5 shrink-0">{icon}</span>
      <div>
        <p className="text-[10px] text-neutral-500 uppercase tracking-wider">{label}</p>
        <p className="text-sm text-neutral-200">{value}</p>
      </div>
    </div>
  );
}

function ExpandedRow({ lead }: { lead: Lead }) {
  const address = [lead.address, lead.number, lead.neighborhood].filter(Boolean).join(", ");
  const location = [address, lead.city && lead.state ? `${lead.city} — ${lead.state}` : lead.city || lead.state].filter(Boolean).join(" / ");

  return (
    <tr>
      <td colSpan={7} className="px-0 py-0 border-b border-neutral-700">
        <div className="bg-neutral-800/60 border-t border-neutral-700 px-8 py-5">
          <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest mb-4">
            Dados completos do lead
          </p>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-8 gap-y-4">
            <Detail icon={<Mail className="w-4 h-4" />} label="E-mail" value={lead.email} />
            <Detail icon={<Phone className="w-4 h-4" />} label="WhatsApp / Telefone" value={lead.phone} />
            <Detail icon={<MapPin className="w-4 h-4" />} label="CEP" value={lead.cep} />
            <Detail
              icon={<MapPin className="w-4 h-4" />}
              label="Endereço"
              value={location || undefined}
            />
            {lead.type === "CONTACT" && (
              <Detail icon={<Tag className="w-4 h-4" />} label="Interesse" value={lead.interest} />
            )}
            {lead.type === "FRANCHISE" && (
              <>
                <Detail icon={<Banknote className="w-4 h-4" />} label="Capital disponível" value={lead.capital} />
                <Detail
                  icon={<Briefcase className="w-4 h-4" />}
                  label="Experiência com gestão"
                  value={lead.experience === "sim" ? "Sim" : lead.experience === "nao" ? "Não" : lead.experience}
                />
              </>
            )}
            <Detail icon={<Calendar className="w-4 h-4" />} label="Recebido em" value={
              new Date(lead.createdAt).toLocaleDateString("pt-BR", {
                day: "2-digit", month: "long", year: "numeric",
                hour: "2-digit", minute: "2-digit",
              })
            } />
          </div>
          {lead.type === "FRANCHISE" && lead.about && (
            <div className="mt-4 pt-4 border-t border-neutral-700">
              <div className="flex items-start gap-2">
                <FileText className="w-4 h-4 text-neutral-500 mt-0.5 shrink-0" />
                <div>
                  <p className="text-[10px] text-neutral-500 uppercase tracking-wider mb-1">Sobre o candidato</p>
                  <p className="text-sm text-neutral-200 leading-relaxed whitespace-pre-wrap">{lead.about}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </td>
    </tr>
  );
}

const Leads: React.FC = () => {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<LeadType | "ALL">("ALL");
  const [filterStatus, setFilterStatus] = useState<LeadStatus | "ALL">("ALL");
  const [filterInterest, setFilterInterest] = useState<InterestFilter>("ALL");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchLeads = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get<{ success: boolean; data: Lead[] }>("/leads");
      setLeads(data.data);
    } catch {
      setError("Não foi possível carregar os leads. Verifique sua conexão com o backend.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchLeads();
  }, []);

  const filtered = leads.filter((l) => {
    if (filterType !== "ALL" && l.type !== filterType) return false;
    if (filterStatus !== "ALL" && l.status !== filterStatus) return false;
    if (filterInterest !== "ALL" && !matchesInterestFilter(l, filterInterest as Exclude<InterestFilter, "ALL">)) return false;
    return true;
  });

  const total = leads.length;
  const novos = leads.filter((l) => l.status === "NEW").length;
  const franquias = leads.filter((l) => l.type === "FRANCHISE").length;
  const whiteLabelCount = leads.filter((l) => l.type === "CONTACT" && isWhiteLabel(l)).length;
  const contatosGerais = leads.filter((l) => l.type === "CONTACT" && !isWhiteLabel(l)).length;

  const toggleExpand = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="p-8 text-white space-y-8">

      {/* TÍTULO */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <Globe className="w-8 h-8 text-[#0055FF]" />
            Leads do Site
          </h1>
          <p className="text-neutral-400 mt-1 text-sm">
            Contatos e candidaturas recebidos pelo site institucional — clique em uma linha para ver todos os dados
          </p>
        </div>
        <button
          onClick={fetchLeads}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-800 border border-neutral-700 text-neutral-300 hover:bg-[#0055FF] hover:text-white hover:border-[#0047DD] transition-all text-sm font-medium"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Atualizar
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <p className="text-neutral-400 text-xs uppercase tracking-wider mb-1">Total</p>
          <p className="text-3xl font-bold">{total}</p>
          <p className="text-neutral-500 text-xs mt-1">{novos} novos</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <p className="text-neutral-400 text-xs uppercase tracking-wider mb-1">Contatos Gerais</p>
          <div className="flex items-center gap-2 mt-1">
            <UserPlus className="w-5 h-5 text-sky-400" />
            <p className="text-3xl font-bold text-sky-400">{contatosGerais}</p>
          </div>
        </div>
        <div className="bg-neutral-900 border border-purple-900/50 rounded-xl p-5">
          <p className="text-neutral-400 text-xs uppercase tracking-wider mb-1">White Label</p>
          <div className="flex items-center gap-2 mt-1">
            <Smartphone className="w-5 h-5 text-purple-400" />
            <p className="text-3xl font-bold text-purple-400">{whiteLabelCount}</p>
          </div>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <p className="text-neutral-400 text-xs uppercase tracking-wider mb-1">Franquias</p>
          <div className="flex items-center gap-2 mt-1">
            <Building2 className="w-5 h-5 text-amber-400" />
            <p className="text-3xl font-bold text-amber-400">{franquias}</p>
          </div>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <p className="text-neutral-400 text-xs uppercase tracking-wider mb-1">Convertidos</p>
          <p className="text-3xl font-bold text-green-400">
            {leads.filter((l) => l.status === "CONVERTED").length}
          </p>
        </div>
      </div>

      {/* FILTROS */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-3 items-center">
          <div className="w-20 flex items-center gap-1 text-neutral-400 text-xs">
            <Filter className="w-3 h-3" /> Tipo
          </div>
          <div className="flex gap-2">
            {(["ALL", "CONTACT", "FRANCHISE"] as const).map((t) => (
              <button
                key={t}
                onClick={() => { setFilterType(t); if (t !== "CONTACT") setFilterInterest("ALL"); }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                  filterType === t
                    ? "bg-[#0055FF] text-white border-[#0047DD]"
                    : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:bg-neutral-700"
                }`}
              >
                {t === "ALL" ? "Todos" : TYPE_LABEL[t]}
              </button>
            ))}
          </div>
        </div>

        {filterType !== "FRANCHISE" && (
          <div className="flex flex-wrap gap-3 items-center">
            <div className="w-20 text-neutral-400 text-xs">Interesse</div>
            <div className="flex flex-wrap gap-2">
              {INTEREST_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setFilterInterest(opt.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                    filterInterest === opt.value
                      ? opt.value === "WHITE_LABEL"
                        ? "bg-purple-600 text-white border-purple-500"
                        : "bg-[#0055FF] text-white border-[#0047DD]"
                      : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:bg-neutral-700"
                  }`}
                >
                  {opt.value === "WHITE_LABEL" && <Smartphone className="w-3 h-3 inline mr-1" />}
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-3 items-center">
          <div className="w-20 text-neutral-400 text-xs">Status</div>
          <div className="flex flex-wrap gap-2">
            {(["ALL", "NEW", "CONTACTED", "CONVERTED", "DISCARDED"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setFilterStatus(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                  filterStatus === s
                    ? "bg-[#0055FF] text-white border-[#0047DD]"
                    : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:bg-neutral-700"
                }`}
              >
                {s === "ALL" ? "Todos" : STATUS_LABEL[s]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* TABELA */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">

        {error && (
          <div className="p-6 text-red-400 text-sm">{error}</div>
        )}

        {loading && !error && (
          <div className="p-10 text-center text-neutral-500 text-sm">Carregando leads...</div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <div className="p-10 text-center text-neutral-500 text-sm">
            Nenhum lead encontrado com os filtros aplicados.
          </div>
        )}

        {!loading && !error && filtered.length > 0 && (
          <table className="w-full text-sm">
            <thead className="bg-neutral-800 border-b border-neutral-700">
              <tr>
                <th className="w-8 px-3 py-3" />
                <th className="text-left px-4 py-3 text-neutral-400 font-semibold">Nome</th>
                <th className="text-left px-4 py-3 text-neutral-400 font-semibold">E-mail</th>
                <th className="text-left px-4 py-3 text-neutral-400 font-semibold">Telefone</th>
                <th className="text-left px-4 py-3 text-neutral-400 font-semibold">Cidade / UF</th>
                <th className="text-left px-4 py-3 text-neutral-400 font-semibold">Tipo</th>
                <th className="text-left px-4 py-3 text-neutral-400 font-semibold">Status</th>
                <th className="text-left px-4 py-3 text-neutral-400 font-semibold">Data</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((lead, i) => {
                const expanded = expandedId === lead.id;
                return (
                  <React.Fragment key={lead.id}>
                    <tr
                      onClick={() => toggleExpand(lead.id)}
                      className={`border-b border-neutral-800 cursor-pointer transition-colors
                        ${expanded ? "bg-neutral-800" : i % 2 === 0 ? "hover:bg-neutral-800/50" : "bg-neutral-800/20 hover:bg-neutral-800/50"}
                      `}
                    >
                      <td className="px-3 py-4 text-neutral-500">
                        {expanded
                          ? <ChevronUp className="w-4 h-4" />
                          : <ChevronDown className="w-4 h-4" />}
                      </td>
                      <td className="px-4 py-4 font-medium">
                        {lead.name}
                        {lead.type === "CONTACT" && isWhiteLabel(lead) && (
                          <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                            WL
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-4 text-neutral-400">{lead.email}</td>
                      <td className="px-4 py-4 text-neutral-400">{lead.phone || "—"}</td>
                      <td className="px-4 py-4 text-neutral-400">
                        {lead.city && lead.state
                          ? `${lead.city} — ${lead.state}`
                          : lead.city || lead.state || "—"}
                      </td>
                      <td className="px-4 py-4">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${TYPE_COLOR[lead.type]}`}>
                          {TYPE_LABEL[lead.type]}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${STATUS_COLOR[lead.status]}`}>
                          {STATUS_LABEL[lead.status]}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-neutral-500 text-xs whitespace-nowrap">
                        {new Date(lead.createdAt).toLocaleDateString("pt-BR", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                    </tr>
                    {expanded && <ExpandedRow lead={lead} />}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

    </div>
  );
};

export default Leads;
