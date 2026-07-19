import React, { useEffect, useState } from "react";
import { UserRound } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { buscarPassageiro, Passageiro } from "../../../services/passageiros.service";
import { PassageiroStatusBadge, StarRating } from "./shared";

const InfoCard = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-3">
    <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">{label}</p>
    <p className="mt-1 text-sm text-neutral-200">{value ?? "—"}</p>
  </div>
);

const Bloco: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div>
    <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-400">{title}</h3>
    <div className="grid grid-cols-2 gap-2.5">{children}</div>
  </div>
);

export interface VisualizarPassageiroModalProps {
  passageiroId: string | null;
  onClose: () => void;
}

const VisualizarPassageiroModal: React.FC<VisualizarPassageiroModalProps> = ({ passageiroId, onClose }) => {
  const [passageiro, setPassageiro] = useState<Passageiro | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!passageiroId) { setPassageiro(null); return; }
    setLoading(true);
    buscarPassageiro(passageiroId).then(setPassageiro).finally(() => setLoading(false));
  }, [passageiroId]);

  return (
    <Dialog open={!!passageiroId} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Visualizar Passageiro</DialogTitle>
        </DialogHeader>

        {loading || !passageiro ? (
          <p className="py-10 text-center text-sm text-neutral-500">Carregando...</p>
        ) : (
          <div className="max-h-[70vh] space-y-5 overflow-y-auto pr-1">
            <div className="flex items-center gap-3">
              {passageiro.profilePhotoUrl ? (
                <img src={passageiro.profilePhotoUrl} alt={passageiro.name} className="h-14 w-14 rounded-full object-cover" />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-neutral-800 text-neutral-500"><UserRound size={22} /></div>
              )}
              <div>
                <p className="text-lg font-semibold text-white">{passageiro.name}</p>
                <div className="mt-1 flex items-center gap-2">
                  <PassageiroStatusBadge status={passageiro.status} />
                  <StarRating value={passageiro.rating} />
                </div>
              </div>
            </div>

            <Bloco title="Dados Pessoais">
              <InfoCard label="Nome" value={passageiro.name} />
              <InfoCard label="CPF" value={passageiro.cpf} />
              <InfoCard label="RG" value="—" />
              <InfoCard label="Data de Nascimento" value={passageiro.birthDate ? new Date(passageiro.birthDate).toLocaleDateString("pt-BR") : "—"} />
            </Bloco>

            <Bloco title="Contato">
              <InfoCard label="Telefone" value={passageiro.phone} />
              <InfoCard label="WhatsApp" value={passageiro.phone} />
              <InfoCard label="E-mail" value={passageiro.email} />
            </Bloco>

            <Bloco title="Endereço">
              <InfoCard label="CEP" value={passageiro.zipCode} />
              <InfoCard label="Rua" value={passageiro.address} />
              <InfoCard label="Cidade" value={passageiro.city} />
              <InfoCard label="Estado" value={passageiro.state} />
            </Bloco>

            <Bloco title="Informações Operacionais">
              <InfoCard label="Data Cadastro" value={new Date(passageiro.createdAt).toLocaleDateString("pt-BR")} />
              <InfoCard label="Última Atualização" value={new Date(passageiro.updatedAt).toLocaleDateString("pt-BR")} />
              <InfoCard label="Total de Corridas" value={passageiro.totalRides.toLocaleString("pt-BR")} />
              <InfoCard label="Status" value={<PassageiroStatusBadge status={passageiro.status} />} />
            </Bloco>

            {passageiro.blockReason && (
              <div className="rounded-lg border border-red-800/40 bg-red-950/20 p-3 text-sm text-red-300">
                Motivo do bloqueio: {passageiro.blockReason}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default VisualizarPassageiroModal;
