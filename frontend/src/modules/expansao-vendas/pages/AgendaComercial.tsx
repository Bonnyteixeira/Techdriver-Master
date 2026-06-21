import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Plus, ChevronLeft, ChevronRight } from "lucide-react";
import AgendaForm from "./AgendaForm";

interface Evento {
  id: number;
  titulo: string;
  tipo: string;
  data: string;
  hora: string;
  lead: string;
  local: string;
  dia: number;
}

const mockEventos: Evento[] = [
  { id: 1, titulo: "Reunião inicial", tipo: "Reunião", data: "20/06/2026", hora: "10:00", lead: "Carlos Eduardo Silva", local: "Google Meet", dia: 20 },
  { id: 2, titulo: "Apresentação da plataforma", tipo: "Apresentação", data: "22/06/2026", hora: "14:00", lead: "Mariana Costa", local: "Escritório SP", dia: 22 },
  { id: 3, titulo: "Follow-up proposta", tipo: "Follow-up", data: "24/06/2026", hora: "09:30", lead: "Roberto Almeida", local: "Telefone", dia: 24 },
  { id: 4, titulo: "Assinatura do contrato", tipo: "Assinatura", data: "27/06/2026", hora: "11:00", lead: "Ana Paula Ferreira", local: "Cartório", dia: 27 },
  { id: 5, titulo: "Visita à cidade", tipo: "Visita", data: "30/06/2026", hora: "08:00", lead: "Diego Nascimento", local: "Fortaleza / CE", dia: 30 },
];

const tipoCores: Record<string, string> = {
  Reunião: "bg-blue-500/20 text-blue-400 border border-blue-500/30",
  Apresentação: "bg-green-500/20 text-green-400 border border-green-500/30",
  "Follow-up": "bg-yellow-500/20 text-yellow-400 border border-yellow-500/30",
  Assinatura: "bg-purple-500/20 text-purple-400 border border-purple-500/30",
  Visita: "bg-orange-500/20 text-orange-400 border border-orange-500/30",
};

const meses = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const diasSemana = ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];

const AgendaComercial: React.FC = () => {
  const navigate = useNavigate();
  const [showForm, setShowForm] = useState(false);
  const today = new Date(2026, 5, 20); // 20 Jun 2026
  const [current, setCurrent] = useState({ month: today.getMonth(), year: today.getFullYear() });

  const firstDay = new Date(current.year, current.month, 1).getDay();
  const daysInMonth = new Date(current.year, current.month + 1, 0).getDate();

  const diasComEvento = new Set(mockEventos.map((e) => e.dia));

  const prevMonth = () => {
    setCurrent((c) => c.month === 0 ? { month: 11, year: c.year - 1 } : { ...c, month: c.month - 1 });
  };
  const nextMonth = () => {
    setCurrent((c) => c.month === 11 ? { month: 0, year: c.year + 1 } : { ...c, month: c.month + 1 });
  };

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-400 hover:text-white transition">
        <ArrowLeft size={22} />
        <span className="text-sm">Voltar</span>
      </button>

      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-bold">Agenda Comercial</h1>
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-2 px-4 py-2 bg-[#0055FF] hover:bg-[#1A6BFF] rounded-lg text-sm font-semibold transition"
        >
          <Plus size={16} />
          Novo Evento
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Calendário */}
        <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <button onClick={prevMonth} className="p-1.5 rounded-lg hover:bg-neutral-800 transition">
              <ChevronLeft size={18} />
            </button>
            <h2 className="font-semibold text-lg">{meses[current.month]} {current.year}</h2>
            <button onClick={nextMonth} className="p-1.5 rounded-lg hover:bg-neutral-800 transition">
              <ChevronRight size={18} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 mb-2">
            {diasSemana.map((d) => (
              <div key={d} className="text-center text-xs text-neutral-500 font-medium py-1">{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: firstDay }).map((_, i) => <div key={`e-${i}`} />)}
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => (
              <div
                key={day}
                className={`relative text-center text-sm py-1.5 rounded-lg cursor-pointer transition ${
                  day === today.getDate() && current.month === today.getMonth()
                    ? "bg-[#0055FF] text-white font-bold"
                    : diasComEvento.has(day) && current.month === 5
                    ? "bg-[#0055FF]/20 text-[#3C82FF] font-medium hover:bg-[#0055FF]/30"
                    : "hover:bg-neutral-800 text-neutral-300"
                }`}
              >
                {day}
                {diasComEvento.has(day) && current.month === 5 && day !== today.getDate() && (
                  <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 bg-[#0055FF] rounded-full" />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Próximos eventos */}
        <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-5">
          <h2 className="font-semibold mb-4">Próximos Eventos</h2>
          <div className="flex flex-col gap-3">
            {mockEventos.map((ev) => (
              <div key={ev.id} className="bg-neutral-800 border border-neutral-700 rounded-lg p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1">
                    <p className="font-medium text-sm">{ev.titulo}</p>
                    <p className="text-xs text-neutral-400 mt-0.5">{ev.data} às {ev.hora}</p>
                    <p className="text-xs text-neutral-500 mt-0.5">{ev.lead}</p>
                    <p className="text-xs text-neutral-500">{ev.local}</p>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${tipoCores[ev.tipo] ?? "bg-neutral-700 text-neutral-300"}`}>
                    {ev.tipo}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <AgendaForm isOpen={showForm} onClose={() => setShowForm(false)} />
    </div>
  );
};

export default AgendaComercial;
