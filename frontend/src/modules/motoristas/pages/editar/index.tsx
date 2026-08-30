import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ShieldCheck, ShieldX, Trash2 } from "lucide-react";
import MotoristaForm, { MotoristaFormValues } from "../MotoristaForm";
import {
  atualizarMotorista, ativarMotorista, aprovarMotorista, bloquearMotorista, buscarMotorista,
  Motorista, removerMotorista, suspenderMotorista,
} from "../../../../services/motoristas.service";
import { categoriasHabilitadasService } from "../../../../services/motoristas-mock.service";
import { MotoristasPageHeader, MotoristasTopNav, MotoristaStatusBadge, MotivoDialog } from "../../components/shared";
import { useToast } from "../../../../components/ui/toast";

const EditarMotorista: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { id } = useParams<{ id: string }>();
  const [motorista, setMotorista] = useState<Motorista | null>(null);
  const [initialValue, setInitialValue] = useState<Partial<MotoristaFormValues> | null>(null);
  const [loading, setLoading] = useState(true);
  const [tipoAcao, setTipoAcao] = useState<"BLOQUEAR" | "SUSPENDER" | null>(null);

  // M-16: erros do backend (403 de tenant, 400 de validação, 409 de conflito)
  // não podem mais ser engolidos — o operador precisa ver o que aconteceu.
  const msgErro = (e: any, fallback: string): string =>
    e?.response?.data?.message
      ? (Array.isArray(e.response.data.message) ? e.response.data.message.join(" · ") : String(e.response.data.message))
      : fallback;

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
      .catch((e) => {
        toast({ variant: "destructive", title: "Erro ao carregar", description: msgErro(e, "Não foi possível carregar o motorista.") });
      })
      .finally(() => setLoading(false));
  };

  useEffect(carregar, [id]);

  const handleSubmit = async (values: MotoristaFormValues) => {
    if (!id) return;
    const enderecoCompleto = [values.address, values.numero].filter(Boolean).join(", ") || values.address;
    let atualizado: Motorista;
    try {
      atualizado = await atualizarMotorista(id, {
        name: values.name, email: values.email, phone: values.phone || undefined, cpf: values.cpf,
        birthDate: values.birthDate || undefined, cnhNumber: values.cnhNumber || undefined,
        cnhCategory: values.cnhCategory || undefined, address: enderecoCompleto || undefined,
        city: values.city || undefined, state: values.state || undefined, zipCode: values.zipCode || undefined,
      });
    } catch (e: any) {
      toast({ variant: "destructive", title: "Erro ao salvar", description: msgErro(e, "Não foi possível atualizar o motorista. Tente novamente.") });
      return;
    }
    setMotorista(atualizado);
    try {
      await categoriasHabilitadasService.update(id, values.categorias);
    } catch (e: any) {
      toast({ variant: "warning", title: "Cadastro salvo, categorias não", description: msgErro(e, "As categorias habilitadas não puderam ser atualizadas.") });
      return;
    }
    // ALTERACAO_CADASTRAL já é registrada no histórico de atividades pelo
    // próprio backend (MotoristasService.update()).
    toast({ variant: "success", title: "Motorista atualizado", description: "As alterações foram salvas com sucesso." });
  };

  const handleAprovarAtivar = async () => {
    if (!motorista) return;
    try {
      const atualizado = motorista.status === "PENDENTE" || motorista.status === "EM_ANALISE"
        ? await aprovarMotorista(motorista.id)
        : await ativarMotorista(motorista.id);
      setMotorista(atualizado);
      toast({ variant: "success", title: "Motorista aprovado/ativado", description: `${atualizado.name} agora está ativo.` });
    } catch (e: any) {
      toast({ variant: "destructive", title: "Não foi possível aprovar/ativar", description: msgErro(e, "Verifique se o cadastro tem CNH, documentos aprovados e veículo ativo.") });
    }
  };

  const confirmarAcao = async (motivo: string) => {
    if (!motorista || !tipoAcao) return;
    try {
      const atualizado = tipoAcao === "BLOQUEAR"
        ? await bloquearMotorista(motorista.id, motivo)
        : await suspenderMotorista(motorista.id, motivo);
      setMotorista(atualizado);
      // BLOQUEIO/SUSPENSAO já são registrados no histórico de atividades pelo
      // próprio backend (MotoristasService.block()/suspend()).
      toast({ variant: "success", title: tipoAcao === "BLOQUEAR" ? "Motorista bloqueado" : "Motorista suspenso", description: `${atualizado.name} — motivo registrado.` });
    } catch (e: any) {
      toast({ variant: "destructive", title: "Ação não concluída", description: msgErro(e, "Não foi possível atualizar o status do motorista.") });
    }
  };

  const handleExcluir = async () => {
    if (!motorista || !window.confirm(`Excluir o motorista "${motorista.name}"? Esta ação não pode ser desfeita.`)) return;
    try {
      await removerMotorista(motorista.id);
      toast({ variant: "success", title: "Motorista excluído", description: `${motorista.name} foi removido.` });
      navigate("/motoristas/lista");
    } catch (e: any) {
      toast({ variant: "destructive", title: "Erro ao excluir", description: msgErro(e, "Não foi possível excluir o motorista.") });
    }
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
