import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ShieldCheck, ShieldX, Trash2 } from "lucide-react";
import PassageiroForm, { PassageiroFormValues } from "../PassageiroForm";
import {
  ativarPassageiro, atualizarPassageiro, bloquearPassageiro, buscarPassageiro, Passageiro, removerPassageiro,
} from "../../../../services/passageiros.service";
import { atividadesPassageirosService, disciplinaPassageirosService } from "../../../../services/passageiros-mock.service";
import { PassageirosPageHeader, PassageirosTopNav, PassageiroStatusBadge, MotivoDialog } from "../../components/shared";
import { useToast } from "../../../../components/ui/toast";

const EditarPassageiro: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { id } = useParams<{ id: string }>();
  const [passageiro, setPassageiro] = useState<Passageiro | null>(null);
  const [initialValue, setInitialValue] = useState<Partial<PassageiroFormValues> | null>(null);
  const [loading, setLoading] = useState(true);
  const [tipoAcao, setTipoAcao] = useState<"BLOQUEAR" | "SUSPENDER" | null>(null);

  const carregar = () => {
    if (!id) return;
    setLoading(true);
    buscarPassageiro(id)
      .then((p) => {
        setPassageiro(p);
        setInitialValue({
          name: p.name, cpf: p.cpf ?? "", birthDate: p.birthDate ? p.birthDate.slice(0, 10) : "",
          phone: p.phone ?? "", email: p.email, zipCode: p.zipCode ?? "", address: p.address ?? "",
          city: p.city ?? "", state: p.state ?? "", status: p.status,
        });
      })
      .finally(() => setLoading(false));
  };

  useEffect(carregar, [id]);

  const handleSubmit = async (values: PassageiroFormValues) => {
    if (!id) return;
    const enderecoCompleto = [values.address, values.numero].filter(Boolean).join(", ") || values.address;
    const atualizado = await atualizarPassageiro(id, {
      name: values.name, email: values.email, phone: values.phone || undefined, cpf: values.cpf || undefined,
      birthDate: values.birthDate || undefined, address: enderecoCompleto || undefined,
      city: values.city || undefined, state: values.state || undefined, zipCode: values.zipCode || undefined,
    }).catch(() => null);
    if (!atualizado) {
      toast({ variant: "destructive", title: "Erro ao salvar", description: "Não foi possível atualizar o passageiro. Tente novamente." });
      return;
    }
    setPassageiro(atualizado);
    await atividadesPassageirosService.registrar({ passageiroId: id, passageiroNome: values.name, tipo: "ALTERACAO_CADASTRAL", descricao: "Dados cadastrais atualizados." });
    toast({ variant: "success", title: "Passageiro atualizado", description: "As alterações foram salvas com sucesso." });
  };

  const handleAtivar = async () => {
    if (!passageiro) return;
    const atualizado = await ativarPassageiro(passageiro.id).catch(() => null);
    if (atualizado) {
      setPassageiro(atualizado);
      toast({ variant: "success", title: "Passageiro ativado", description: `${atualizado.name} agora está ativo.` });
    } else {
      toast({ variant: "destructive", title: "Não foi possível ativar", description: "Tente novamente em instantes." });
    }
  };

  const confirmarAcao = async (motivo: string) => {
    if (!passageiro || !tipoAcao) return;
    const alvo = passageiro;
    let ok = false;
    if (tipoAcao === "BLOQUEAR") {
      const atualizado = await bloquearPassageiro(alvo.id, motivo).catch(() => null);
      if (atualizado) { setPassageiro(atualizado); ok = true; }
    } else {
      ok = await disciplinaPassageirosService.create({
        passageiroId: alvo.id, passageiroNome: alvo.name, tipo: "SUSPENSAO",
        motivo, observacoes: "", dataInicial: new Date().toISOString().slice(0, 10), dataFinal: null,
      }).then(() => true).catch(() => false);
    }
    if (ok) {
      await atividadesPassageirosService.registrar({ passageiroId: alvo.id, passageiroNome: alvo.name, tipo: tipoAcao === "BLOQUEAR" ? "BLOQUEIO" : "SUSPENSAO", descricao: motivo });
      toast({ variant: "success", title: tipoAcao === "BLOQUEAR" ? "Passageiro bloqueado" : "Passageiro suspenso", description: `${alvo.name} — motivo registrado.` });
    } else {
      toast({ variant: "destructive", title: "Ação não concluída", description: "Não foi possível atualizar o status do passageiro." });
    }
  };

  const handleExcluir = async () => {
    if (!passageiro || !window.confirm(`Excluir o passageiro "${passageiro.name}"? Esta ação não pode ser desfeita.`)) return;
    try {
      await removerPassageiro(passageiro.id);
      toast({ variant: "success", title: "Passageiro excluído", description: `${passageiro.name} foi removido.` });
      navigate("/passageiros/lista");
    } catch {
      toast({ variant: "destructive", title: "Erro ao excluir", description: "Não foi possível excluir o passageiro." });
    }
  };

  if (loading) return <div className="p-6 text-white">Carregando passageiro...</div>;
  if (!passageiro || !initialValue) return <div className="p-6 text-white">Passageiro não encontrado.</div>;

  return (
    <div className="space-y-4 p-6 text-white">
      <PassageirosPageHeader
        title="Editar Passageiro"
        subtitle={<span className="flex items-center gap-2">{passageiro.name} <PassageiroStatusBadge status={passageiro.status} /></span>}
        back
        actions={
          <>
            {passageiro.status !== "ATIVO" && (
              <button onClick={() => void handleAtivar()} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-600 transition"><ShieldCheck size={15} /> Ativar</button>
            )}
            <button onClick={() => setTipoAcao("SUSPENDER")} className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-800 px-3.5 py-2 text-sm text-white hover:bg-neutral-700 transition"><ShieldX size={15} /> Suspender</button>
            <button onClick={() => setTipoAcao("BLOQUEAR")} className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-800 px-3.5 py-2 text-sm text-white hover:bg-neutral-700 transition"><ShieldX size={15} /> Bloquear</button>
            <button onClick={() => void handleExcluir()} className="inline-flex items-center gap-1.5 rounded-lg bg-red-900 px-3.5 py-2 text-sm text-red-100 hover:bg-red-800 transition"><Trash2 size={15} /> Excluir</button>
          </>
        }
      />
      <PassageirosTopNav />

      <div className="mx-auto max-w-5xl">
        <PassageiroForm initialValue={initialValue} onSubmit={handleSubmit} onCancel={() => navigate("/passageiros/lista")} submitLabel="Salvar Alterações" isEdit />
      </div>

      <MotivoDialog
        open={!!tipoAcao}
        onOpenChange={(open) => { if (!open) setTipoAcao(null); }}
        title={tipoAcao === "BLOQUEAR" ? "Bloquear passageiro" : "Suspender passageiro"}
        description="Informe o motivo — o passageiro poderá visualizar esta justificativa no aplicativo."
        confirmLabel={tipoAcao === "BLOQUEAR" ? "Bloquear Passageiro" : "Suspender Passageiro"}
        destructive
        onConfirm={confirmarAcao}
      />
    </div>
  );
};

export default EditarPassageiro;
