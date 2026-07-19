import React, { useMemo, useState } from "react";
import { Search, User } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { Contact } from "../../../../services/messaging.service";
import { labelCargo } from "../../components/shared";
import { iniciais } from "./utils";

export interface NovaConversaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contatos: Contact[];
  tenantPorId: Map<string, string>;
  permitirEntreFranquias: boolean;
  isMaster: boolean;
  meuId?: string;
  meuTenantId?: string | null;
  onIniciar: (contato: Contact) => void;
}

const NovaConversaDialog: React.FC<NovaConversaDialogProps> = ({ open, onOpenChange, contatos, tenantPorId, permitirEntreFranquias, isMaster, meuId, meuTenantId, onIniciar }) => {
  const [busca, setBusca] = useState("");

  const elegiveis = useMemo(() => {
    return contatos.filter((c) => {
      if (c.id === meuId) return false;
      if (isMaster || permitirEntreFranquias) return true;
      // Franquia com comunicação entre franquias desativada: só Matriz/departamentos + própria equipe.
      return !c.tenantId || c.tenantId === meuTenantId;
    });
  }, [contatos, isMaster, permitirEntreFranquias, meuId, meuTenantId]);

  const filtrados = useMemo(
    () => elegiveis.filter((c) => !busca || c.name.toLowerCase().includes(busca.toLowerCase()) || c.email.toLowerCase().includes(busca.toLowerCase())),
    [elegiveis, busca]
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] overflow-hidden p-0">
        <DialogHeader className="p-6 pb-0"><DialogTitle>Nova Conversa</DialogTitle></DialogHeader>
        <div className="px-6 pt-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome ou e-mail..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 py-2.5 pl-9 pr-3 text-sm text-white outline-none focus:border-blue-500" />
          </div>
        </div>
        <div className="max-h-[50vh] overflow-y-auto p-6 pt-3">
          {filtrados.length === 0 ? (
            <p className="py-6 text-center text-sm text-neutral-500">Nenhum contato encontrado.</p>
          ) : (
            <div className="space-y-1">
              {filtrados.map((c) => (
                <button
                  key={c.id}
                  onClick={() => onIniciar(c)}
                  className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition hover:bg-neutral-800"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-neutral-800 text-xs font-semibold text-neutral-300">
                    {c.avatar ? <img src={c.avatar} className="h-9 w-9 rounded-full object-cover" alt="" /> : iniciais(c.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{c.name}</p>
                    <p className="truncate text-xs text-neutral-500">{labelCargo(c.role)} {c.tenantId && tenantPorId.get(c.tenantId) ? `· ${tenantPorId.get(c.tenantId)}` : ""}</p>
                  </div>
                  <User size={14} className="shrink-0 text-neutral-600" />
                </button>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default NovaConversaDialog;
