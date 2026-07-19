import React, { useEffect, useState } from "react";
import { Car } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { buscarVeiculo, Veiculo } from "../../../services/veiculos.service";
import { buscarMotorista, Motorista } from "../../../services/motoristas.service";
import { categoriasPermitidasVeiculoService, CategoriasPermitidasVeiculo, detalhesExtrasVeiculoService, DetalhesExtrasVeiculo } from "../../../services/veiculos-mock.service";
import { VeiculoStatusBadge } from "./shared";
import { MotoristaStatusBadge } from "../../motoristas/components/shared";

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

export interface VisualizarVeiculoModalProps {
  veiculoId: string | null;
  onClose: () => void;
}

const VisualizarVeiculoModal: React.FC<VisualizarVeiculoModalProps> = ({ veiculoId, onClose }) => {
  const [veiculo, setVeiculo] = useState<Veiculo | null>(null);
  const [motorista, setMotorista] = useState<Motorista | null>(null);
  const [categorias, setCategorias] = useState<CategoriasPermitidasVeiculo | null>(null);
  const [extras, setExtras] = useState<DetalhesExtrasVeiculo | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!veiculoId) { setVeiculo(null); setMotorista(null); return; }
    setLoading(true);
    Promise.all([
      buscarVeiculo(veiculoId),
      categoriasPermitidasVeiculoService.get(veiculoId),
      detalhesExtrasVeiculoService.get(veiculoId),
    ])
      .then(([v, cats, ext]) => {
        setVeiculo(v);
        setCategorias(cats);
        setExtras(ext);
        return v.motoristaId ? buscarMotorista(v.motoristaId).catch(() => null) : null;
      })
      .then(setMotorista)
      .finally(() => setLoading(false));
  }, [veiculoId]);

  return (
    <Dialog open={!!veiculoId} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Visualizar Veículo</DialogTitle>
        </DialogHeader>

        {loading || !veiculo ? (
          <p className="py-10 text-center text-sm text-neutral-500">Carregando...</p>
        ) : (
          <div className="max-h-[70vh] space-y-5 overflow-y-auto pr-1">
            <div className="flex items-center gap-3">
              {veiculo.fotoUrl ? (
                <img src={veiculo.fotoUrl} alt={veiculo.placa} className="h-14 w-20 rounded-lg object-cover" />
              ) : (
                <div className="flex h-14 w-20 items-center justify-center rounded-lg bg-neutral-800 text-neutral-500"><Car size={22} /></div>
              )}
              <div>
                <p className="text-lg font-semibold text-white">{veiculo.placa} — {veiculo.marca} {veiculo.modelo}</p>
                <div className="mt-1"><VeiculoStatusBadge status={veiculo.status} /></div>
              </div>
            </div>

            <Bloco title="Dados do Veículo">
              <InfoCard label="Placa" value={veiculo.placa} />
              <InfoCard label="Renavam" value={veiculo.renavam} />
              <InfoCard label="Chassi" value={veiculo.chassi} />
              <InfoCard label="Marca" value={veiculo.marca} />
              <InfoCard label="Modelo" value={veiculo.modelo} />
              <InfoCard label="Versão" value={extras?.versao} />
              <InfoCard label="Ano Fabricação" value={veiculo.ano} />
              <InfoCard label="Ano Modelo" value={extras?.anoModelo || veiculo.ano} />
              <InfoCard label="Cor" value={veiculo.cor} />
            </Bloco>

            <Bloco title="Características">
              <InfoCard label="Quantidade de Portas" value={extras?.quantidadePortas} />
              <InfoCard label="Quantidade de Lugares" value={extras?.quantidadeLugares} />
              <InfoCard label="Ar Condicionado" value={extras?.arCondicionado ? "Sim" : "Não"} />
              <InfoCard label="Porta-Malas Grande" value={extras?.portaMalasGrande ? "Sim" : "Não"} />
              <InfoCard label="Acessibilidade" value={extras?.acessibilidade ? "Sim" : "Não"} />
            </Bloco>

            <Bloco title="Motorista Vinculado">
              {motorista ? (
                <>
                  <InfoCard label="Nome" value={motorista.name} />
                  <InfoCard label="CPF" value={motorista.cpf} />
                  <InfoCard label="Telefone" value={motorista.phone} />
                  <InfoCard label="Status" value={<MotoristaStatusBadge status={motorista.status} />} />
                </>
              ) : (
                <p className="col-span-2 text-sm text-neutral-500">Nenhum motorista vinculado a este veículo.</p>
              )}
            </Bloco>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-400">Categorias Permitidas</h3>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: "Econômico", ativo: categorias?.economico },
                  { label: "Executivo", ativo: categorias?.executivo },
                  { label: "SUV", ativo: categorias?.suv },
                  { label: "Táxi", ativo: categorias?.taxi },
                  { label: "Moto", ativo: categorias?.moto },
                ].map((c) => (
                  <span key={c.label} className={`rounded-full border px-3 py-1 text-xs font-semibold ${c.ativo ? "border-emerald-800/40 bg-emerald-500/10 text-emerald-300" : "border-neutral-700 bg-neutral-800 text-neutral-500"}`}>
                    {c.ativo ? "☑" : "☐"} {c.label}
                  </span>
                ))}
              </div>
            </div>

            {veiculo.blockReason && (
              <div className="rounded-lg border border-red-800/40 bg-red-950/20 p-3 text-sm text-red-300">
                Motivo do bloqueio: {veiculo.blockReason}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default VisualizarVeiculoModal;
