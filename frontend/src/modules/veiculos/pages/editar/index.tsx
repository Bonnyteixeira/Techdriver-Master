import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CheckCircle2, ShieldCheck, ShieldX, Trash2 } from "lucide-react";
import VeiculoForm, { VeiculoFormValues, CATEGORIA_BACKEND } from "../VeiculoForm";
import {
  ativarVeiculo, atualizarVeiculo, bloquearVeiculo, buscarVeiculo, removerVeiculo, vincularMotorista, Veiculo,
} from "../../../../services/veiculos.service";
import { categoriasPermitidasVeiculoService, detalhesExtrasVeiculoService, atividadesVeiculoService, disciplinaVeiculoService } from "../../../../services/veiculos-mock.service";
import { VeiculosPageHeader, VeiculosTopNav, VeiculoStatusBadge, MotivoDialog } from "../../components/shared";

const EditarVeiculo: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [veiculo, setVeiculo] = useState<Veiculo | null>(null);
  const [initialValue, setInitialValue] = useState<Partial<VeiculoFormValues> | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [tipoAcao, setTipoAcao] = useState<"BLOQUEAR" | "SUSPENDER" | null>(null);

  const carregar = () => {
    if (!id) return;
    setLoading(true);
    Promise.all([buscarVeiculo(id), categoriasPermitidasVeiculoService.get(id), detalhesExtrasVeiculoService.get(id)])
      .then(([v, cats, extras]) => {
        setVeiculo(v);
        setInitialValue({
          placa: v.placa, renavam: v.renavam ?? "", chassi: v.chassi ?? "", marca: v.marca, modelo: v.modelo,
          versao: extras.versao, anoFabricacao: String(v.ano), anoModelo: extras.anoModelo || String(v.ano), cor: v.cor,
          quantidadePortas: extras.quantidadePortas, quantidadeLugares: extras.quantidadeLugares,
          arCondicionado: extras.arCondicionado, portaMalasGrande: extras.portaMalasGrande, acessibilidade: extras.acessibilidade,
          motoristaId: v.motoristaId ?? "",
          categorias: { economico: cats.economico, executivo: cats.executivo, suv: cats.suv, taxi: cats.taxi, moto: cats.moto },
          fotoFrontal: v.fotoUrl ?? "", fotoTraseira: extras.fotoTraseira, fotoLateralDireita: extras.fotoLateralDireita,
          fotoLateralEsquerda: extras.fotoLateralEsquerda, fotoInterna: extras.fotoInterna,
        });
      })
      .finally(() => setLoading(false));
  };

  useEffect(carregar, [id]);

  const handleSubmit = async (values: VeiculoFormValues) => {
    if (!id) return;
    const categoriaChave = (["economico", "executivo", "suv", "taxi", "moto"] as const).find((k) => values.categorias[k]) ?? "economico";
    const atualizado = await atualizarVeiculo(id, {
      placa: values.placa, marca: values.marca, modelo: values.modelo, ano: Number(values.anoFabricacao) || veiculo?.ano,
      cor: values.cor, renavam: values.renavam || undefined, chassi: values.chassi || undefined,
      categoria: CATEGORIA_BACKEND[categoriaChave], fotoUrl: values.fotoFrontal || undefined,
    }).catch(() => null);
    if (atualizado) setVeiculo(atualizado);

    if (values.motoristaId && values.motoristaId !== veiculo?.motoristaId) {
      await vincularMotorista(id, values.motoristaId).catch(() => null);
    }

    await categoriasPermitidasVeiculoService.update(id, values.categorias);
    await detalhesExtrasVeiculoService.update(id, {
      versao: values.versao, anoModelo: values.anoModelo,
      quantidadePortas: values.quantidadePortas, quantidadeLugares: values.quantidadeLugares,
      arCondicionado: values.arCondicionado, portaMalasGrande: values.portaMalasGrande, acessibilidade: values.acessibilidade,
      fotoTraseira: values.fotoTraseira, fotoLateralDireita: values.fotoLateralDireita,
      fotoLateralEsquerda: values.fotoLateralEsquerda, fotoInterna: values.fotoInterna,
    });
    await atividadesVeiculoService.registrar({ veiculoId: id, veiculoPlaca: values.placa, tipo: "ALTERACAO", descricao: "Dados cadastrais atualizados." });
    setMessage("Veículo atualizado com sucesso.");
  };

  const handleAtivar = async () => {
    if (!veiculo) return;
    const atualizado = await ativarVeiculo(veiculo.id).catch(() => null);
    if (atualizado) { setVeiculo(atualizado); setMessage("Veículo ativado."); }
  };

  const confirmarAcao = async (motivo: string) => {
    if (!veiculo || !tipoAcao) return;
    if (tipoAcao === "BLOQUEAR") {
      const atualizado = await bloquearVeiculo(veiculo.id, motivo).catch(() => null);
      if (atualizado) setVeiculo(atualizado);
    }
    await disciplinaVeiculoService.create({
      veiculoId: veiculo.id, veiculoPlaca: veiculo.placa, tipo: tipoAcao === "BLOQUEAR" ? "BLOQUEIO_PERMANENTE" : "SUSPENSAO",
      motivo, observacoes: "", dataInicial: new Date().toISOString().slice(0, 10), dataFinal: null,
    });
    await atividadesVeiculoService.registrar({ veiculoId: veiculo.id, veiculoPlaca: veiculo.placa, tipo: tipoAcao === "BLOQUEAR" ? "BLOQUEIO" : "SUSPENSAO", descricao: motivo });
  };

  const handleExcluir = async () => {
    if (!veiculo || !window.confirm(`Excluir o veículo "${veiculo.placa}"? Esta ação não pode ser desfeita.`)) return;
    await removerVeiculo(veiculo.id).catch(() => null);
    navigate("/veiculos/lista");
  };

  if (loading) return <div className="p-6 text-white">Carregando veículo...</div>;
  if (!veiculo || !initialValue) return <div className="p-6 text-white">Veículo não encontrado.</div>;

  return (
    <div className="space-y-4 p-6 text-white">
      <VeiculosPageHeader
        title="Editar Veículo"
        subtitle={<span className="flex items-center gap-2">{veiculo.placa} <VeiculoStatusBadge status={veiculo.status} /></span>}
        back
        actions={
          <>
            {veiculo.status !== "ATIVO" && (
              <button onClick={() => void handleAtivar()} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-600 transition"><ShieldCheck size={15} /> Ativar</button>
            )}
            <button onClick={() => setTipoAcao("SUSPENDER")} className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-800 px-3.5 py-2 text-sm text-white hover:bg-neutral-700 transition"><ShieldX size={15} /> Suspender</button>
            <button onClick={() => setTipoAcao("BLOQUEAR")} className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-800 px-3.5 py-2 text-sm text-white hover:bg-neutral-700 transition"><ShieldX size={15} /> Bloquear</button>
            <button onClick={() => void handleExcluir()} className="inline-flex items-center gap-1.5 rounded-lg bg-red-900 px-3.5 py-2 text-sm text-red-100 hover:bg-red-800 transition"><Trash2 size={15} /> Excluir</button>
          </>
        }
      />
      <VeiculosTopNav />

      {message && <div className="flex items-center gap-2 rounded-lg border border-emerald-700 bg-emerald-900/20 p-3 text-sm text-emerald-200"><CheckCircle2 size={15} /> {message}</div>}

      <div className="mx-auto max-w-5xl">
        <VeiculoForm initialValue={initialValue} onSubmit={handleSubmit} onCancel={() => navigate("/veiculos/lista")} submitLabel="Salvar Alterações" />
      </div>

      <MotivoDialog
        open={!!tipoAcao}
        onOpenChange={(open) => { if (!open) setTipoAcao(null); }}
        title={tipoAcao === "BLOQUEAR" ? "Bloquear veículo" : "Suspender veículo"}
        description="Informe o motivo desta ação sobre o veículo."
        confirmLabel={tipoAcao === "BLOQUEAR" ? "Bloquear Veículo" : "Suspender Veículo"}
        destructive
        onConfirm={confirmarAcao}
      />
    </div>
  );
};

export default EditarVeiculo;
