import React, { useMemo } from "react";
import { User, Phone, MessageCircle, History, MapPin, Star, Search } from "lucide-react";
import { Passageiro } from "../../../../services/passageiros.service";
import { Corrida } from "../../../../services/corridas.service";
import { ClienteFrequente, CanalAtendimento } from "../../../../services/central-atendimento.service";
import { SectionCard, CanalBadge } from "../../components/shared";
import { FormState } from "./types";

function formatarTelefone(digits: string): string {
  const d = digits.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

const CANAIS_PADRAO: readonly CanalAtendimento[] = ["TELEFONE", "WHATSAPP"];

export interface PassageiroCardProps {
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
  passageiros: Passageiro[];
  corridas: Corrida[];
  clientesFrequentes: ClienteFrequente[];
  canais?: readonly CanalAtendimento[];
  /** Configuração da franquia (Central de Atendimento) — gate real dos toggles. */
  mostrarHistorico?: boolean;
  mostrarFavoritos?: boolean;
}

const PassageiroCard: React.FC<PassageiroCardProps> = ({ form, setForm, passageiros, corridas, clientesFrequentes, canais, mostrarHistorico = true, mostrarFavoritos = true }) => {
  const CANAIS = canais && canais.length ? canais : CANAIS_PADRAO;
  const canalAtivo = CANAIS.includes(form.canal) ? form.canal : CANAIS[0];
  const telefoneDigits = form.telefone.replace(/\D/g, "");

  const passageiroEncontrado = useMemo(() => {
    if (telefoneDigits.length < 10) return null;
    return passageiros.find((p) => (p.phone ?? "").replace(/\D/g, "") === telefoneDigits) ?? null;
  }, [telefoneDigits, passageiros]);

  const clienteFrequenteEncontrado = useMemo(() => {
    if (telefoneDigits.length < 10) return null;
    return clientesFrequentes.find((c) => c.telefone.replace(/\D/g, "") === telefoneDigits) ?? null;
  }, [telefoneDigits, clientesFrequentes]);

  React.useEffect(() => {
    if (passageiroEncontrado && form.passageiroExistente?.id !== passageiroEncontrado.id) {
      setForm((f) => ({ ...f, passageiroExistente: passageiroEncontrado, clienteNome: passageiroEncontrado.name }));
    } else if (!passageiroEncontrado && form.passageiroExistente) {
      setForm((f) => ({ ...f, passageiroExistente: null }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passageiroEncontrado]);

  React.useEffect(() => {
    setForm((f) => ({ ...f, clienteFrequente: clienteFrequenteEncontrado }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clienteFrequenteEncontrado]);

  const ultimaCorrida = useMemo(() => {
    if (!passageiroEncontrado) return null;
    return corridas
      .filter((c) => c.passageiroId === passageiroEncontrado.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0] ?? null;
  }, [passageiroEncontrado, corridas]);

  const qtdCorridas = useMemo(
    () => (passageiroEncontrado ? corridas.filter((c) => c.passageiroId === passageiroEncontrado.id).length : 0),
    [passageiroEncontrado, corridas]
  );

  return (
    <SectionCard title="Dados do Passageiro" description="Digite o telefone para buscar automaticamente.">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {CANAIS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setForm((f) => ({ ...f, canal: c }))}
              className={canalAtivo === c ? "" : "opacity-60 hover:opacity-100 transition"}
            >
              <CanalBadge canal={c} />
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Telefone *</label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
              <input
                value={form.telefone}
                onChange={(e) => setForm((f) => ({ ...f, telefone: formatarTelefone(e.target.value) }))}
                placeholder="(XX) XXXXX-XXXX"
                className="w-full rounded-lg border border-neutral-700 bg-neutral-800 py-2.5 pl-9 pr-3 text-sm text-white outline-none focus:border-blue-500"
              />
              {telefoneDigits.length >= 10 && <Search size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500" />}
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome Completo *</label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
              <input
                value={form.clienteNome}
                onChange={(e) => setForm((f) => ({ ...f, clienteNome: e.target.value }))}
                placeholder="Nome do passageiro"
                className="w-full rounded-lg border border-neutral-700 bg-neutral-800 py-2.5 pl-9 pr-3 text-sm text-white outline-none focus:border-blue-500"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">WhatsApp</label>
            <div className="relative">
              <MessageCircle className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
              <input
                value={form.whatsapp}
                onChange={(e) => setForm((f) => ({ ...f, whatsapp: formatarTelefone(e.target.value) }))}
                placeholder="(XX) XXXXX-XXXX"
                className="w-full rounded-lg border border-neutral-700 bg-neutral-800 py-2.5 pl-9 pr-3 text-sm text-white outline-none focus:border-blue-500"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Observações</label>
            <input
              value={form.observacoesCliente}
              onChange={(e) => setForm((f) => ({ ...f, observacoesCliente: e.target.value }))}
              placeholder="Alguma observação sobre o cliente..."
              className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2.5 text-sm text-white outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {passageiroEncontrado && (
          <div className="rounded-lg border border-emerald-800/40 bg-emerald-500/10 p-3 text-sm">
            <p className="mb-2 font-semibold text-emerald-300">Cliente encontrado — dados preenchidos automaticamente</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <p className="flex items-center gap-1.5 text-neutral-300"><User size={13} /> {passageiroEncontrado.name}</p>
              <p className="flex items-center gap-1.5 text-neutral-300"><Star size={13} className="text-amber-400" /> {qtdCorridas} corrida(s) realizadas</p>
              {mostrarHistorico && ultimaCorrida && (
                <>
                  <p className="flex items-center gap-1.5 text-neutral-400"><History size={13} /> Última corrida: {new Date(ultimaCorrida.createdAt).toLocaleDateString("pt-BR")}</p>
                  <p className="flex items-center gap-1.5 text-neutral-400" title={ultimaCorrida.origemEndereco}><MapPin size={13} /> Último endereço: {ultimaCorrida.origemEndereco}</p>
                </>
              )}
            </div>
            {mostrarFavoritos && clienteFrequenteEncontrado && (
              <div className="mt-2 border-t border-emerald-800/30 pt-2">
                <p className="text-xs uppercase tracking-[0.15em] text-emerald-400">Endereços Favoritos</p>
                <p className="text-neutral-300">{clienteFrequenteEncontrado.enderecoPrincipal}</p>
                {clienteFrequenteEncontrado.enderecoSecundario && <p className="text-neutral-400">{clienteFrequenteEncontrado.enderecoSecundario}</p>}
              </div>
            )}
          </div>
        )}
      </div>
    </SectionCard>
  );
};

export default PassageiroCard;
