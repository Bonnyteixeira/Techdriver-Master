import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CheckCircle2, ShieldCheck, ShieldX, Trash2 } from "lucide-react";
import MotoristaForm, { MotoristaFormValues } from "../MotoristaForm";
import {
  atualizarMotorista, ativarMotorista, aprovarMotorista, bloquearMotorista, buscarMotorista,
  Motorista, removerMotorista, suspenderMotorista,
} from "../../../../services/motoristas.service";
import { categoriasHabilitadasService, atividadesService } from "../../../../services/motoristas-mock.service";
import { MotoristasPageHeader, MotoristasTopNav, MotoristaStatusBadge, MotivoDialog } from "../../components/shared";

const EditarMotorista: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [motorista, setMotorista] = useState<Motorista | null>(null);
  const [initialValue, setInitialValue] = useState<Partial<MotoristaFormValues> | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [tipoAcao, setTipoAcao] = useState<"BLOQUEAR" | "SUSPENDER" | null>(null);

  const carregar = () => {
    if (!id) return;
    setLoading(true);
    Promise.all([buscarMotorista(id), categoriasHabilitadasService.get(id)])
      .then(([m, cats]) => {
        setMotorista(m);
        setInitialValue({
          name: m.name, cpf: m.cpf, cnhNumber: m.cnhNumber ?? "", cnhCategory: m.cnhCategory ?? "",
          birthDate: m.birthDate ? m.birthDate.slice(0, 10) : "", phone: m.phone ?? "", email: m.email,
          zipCode: m.zipCode ?? "", address: m.address ?? "", city: m.city ?? "", state: m.state ?? "",
          categorias: { moto: cats.moto, economico: cats.economico, executivo: cats.executivo, suv: cats.suv, taxi: cats.taxi },
          status: m.status,
        });
      })
      .finally(() => setLoading(false));
  };

  useEffect(carregar, [id]);

  const handleSubmit = async (values: MotoristaFormValues) => {
    if (!id) return;
    const enderecoCompleto = [values.address, values.numero].filter(Boolean).join(", ") || values.address;
    const atualizado = await atualizarMotorista(id, {
      name: values.name, email: values.email, phone: values.phone || undefined, cpf: values.cpf,
      birthDate: values.birthDate || undefined, cnhNumber: values.cnhNumber || undefined,
      cnhCategory: values.cnhCategory || undefined, address: enderecoCompleto || undefined,
      city: values.city || undefined, state: values.state || undefined, zipCode: values.zipCode || undefined,
    }).catch(() => null);
    if (atualizado) setMotorista(atualizado);
    await categoriasHabilitadasService.update(id, values.categorias);
    await atividadesService.registrar({ motoristaId: id, motoristaNome: values.name, tipo: "ALTERACAO_CADASTRAL", descricao: "Dados cadastrais atualizados." });
    setMessage("Motorista atualizado com sucesso.");
  };

  const handleAprovarAtivar = async () => {
    if (!motorista) return;
    const atualizado = motorista.status === "PENDENTE" || motorista.status === "EM_ANALISE"
      ? await aprovarMotorista(motorista.id).catch(() => null)
      : await ativarMotorista(motorista.id).catch(() => null);
    if (atualizado) { setMotorista(atualizado); setMessage("Motorista aprovado/ativado."); }
  };

  const confirmarAcao = async (motivo: string) => {
    if (!motorista || !tipoAcao) return;
    const atualizado = tipoAcao === "BLOQUEAR"
      ? await bloquearMotorista(motorista.id, motivo).catch(() => null)
      : await suspenderMotorista(motorista.id, motivo).catch(() => null);
    if (atualizado) {
      setMotorista(atualizado);
      await atividadesService.registrar({ motoristaId: motorista.id, motoristaNome: motorista.name, tipo: tipoAcao === "BLOQUEAR" ? "BLOQUEIO" : "SUSPENSAO", descricao: motivo });
    }
  };

  const handleExcluir = async () => {
    if (!motorista || !window.confirm(`Excluir o motorista "${motorista.name}"? Esta ação não pode ser desfeita.`)) return;
    await removerMotorista(motorista.id).catch(() => null);
    navigate("/motoristas/lista");
  };

  if (loading) return <div className="p-6 text-white">Carregando motorista...</div>;
  if (!motorista || !initialValue) return <div className="p-6 text-white">Motorista não encontrado.</div>;

  return (
    <div className="space-y-4 p-6 text-white">
      <MotoristasPageHeader
        title="Editar Motorista"
        subtitle={<span className="flex items-center gap-2">{motorista.name} <MotoristaStatusBadge status={motorista.status} /></span>}
        back
        actions={
          <>
            {(motorista.status === "PENDENTE" || motorista.status === "EM_ANALISE" || motorista.status === "SUSPENSO" || motorista.status === "INATIVO") && (
              <button onClick={() => void handleAprovarAtivar()} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-600 transition"><ShieldCheck size={15} /> Aprovar / Ativar</button>
            )}
            <button onClick={() => setTipoAcao("SUSPENDER")} className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-800 px-3.5 py-2 text-sm text-white hover:bg-neutral-700 transition"><ShieldX size={15} /> Suspender</button>
            <button onClick={() => setTipoAcao("BLOQUEAR")} className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-800 px-3.5 py-2 text-sm text-white hover:bg-neutral-700 transition"><ShieldX size={15} /> Bloquear</button>
            <button onClick={() => void handleExcluir()} className="inline-flex items-center gap-1.5 rounded-lg bg-red-900 px-3.5 py-2 text-sm text-red-100 hover:bg-red-800 transition"><Trash2 size={15} /> Excluir</button>
          </>
        }
      />
      <MotoristasTopNav />

      {message && <div className="flex items-center gap-2 rounded-lg border border-emerald-700 bg-emerald-900/20 p-3 text-sm text-emerald-200"><CheckCircle2 size={15} /> {message}</div>}

      <div className="mx-auto max-w-5xl">
        <MotoristaForm initialValue={initialValue} onSubmit={handleSubmit} onCancel={() => navigate("/motoristas/lista")} submitLabel="Salvar Alterações" isEdit />
      </div>

      <MotivoDialog
        open={!!tipoAcao}
        onOpenChange={(open) => { if (!open) setTipoAcao(null); }}
        title={tipoAcao === "BLOQUEAR" ? "Bloquear motorista" : "Suspender motorista"}
        description="Informe o motivo — o motorista poderá visualizar esta justificativa no aplicativo."
        confirmLabel={tipoAcao === "BLOQUEAR" ? "Bloquear Motorista" : "Suspender Motorista"}
        destructive
        onConfirm={confirmarAcao}
      />
    </div>
  );
};

export default EditarMotorista;
