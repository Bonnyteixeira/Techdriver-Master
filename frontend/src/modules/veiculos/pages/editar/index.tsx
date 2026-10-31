import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ShieldCheck, ShieldX, Trash2 } from "lucide-react";
import VeiculoForm, { VeiculoFormValues, CATEGORIA_BACKEND } from "../VeiculoForm";
import {
  ativarVeiculo, atualizarVeiculo, bloquearVeiculo, buscarVeiculo, removerVeiculo, vincularMotorista, Veiculo, TipoFotoVeiculo, PosicaoFotoVeiculo,
} from "../../../../services/veiculos.service";
import {
  carregarFotosServidor, carregarPosicoes, fotosLegadas, FotosForm, posicaoPrincipal, SEM_FOTOS_LEGADAS, sincronizarFotos,
} from "../../components/fotos";
import { categoriasPermitidasVeiculoService, detalhesExtrasVeiculoService, atividadesVeiculoService, disciplinaVeiculoService } from "../../../../services/veiculos-mock.service";
import { VeiculosPageHeader, VeiculosTopNav, VeiculoStatusBadge, MotivoDialog } from "../../components/shared";
import { useToast } from "../../../../components/ui/toast";
import { useCarregamento } from "../../../../hooks/useCarregamento";

const EditarVeiculo: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { id } = useParams<{ id: string }>();
  const [veiculo, setVeiculo] = useState<Veiculo | null>(null);
  const [initialValue, setInitialValue] = useState<Partial<VeiculoFormValues> | null>(null);
  const [tipoAcao, setTipoAcao] = useState<"BLOQUEAR" | "SUSPENDER" | null>(null);
  // Posições que já têm foto no servidor (para "remover" virar DELETE) e os object URLs a liberar.
  const [noServidor, setNoServidor] = useState<Record<TipoFotoVeiculo, boolean>>({});
  const [posicoes, setPosicoes] = useState<PosicaoFotoVeiculo[]>([]);
  const urlsCriadas = useRef<string[]>([]);
  useEffect(() => () => urlsCriadas.current.forEach((u) => URL.revokeObjectURL(u)), []);
  const principal = posicaoPrincipal(posicoes);

  const { loading } = useCarregamento(() => {
    if (!id) return;
    return Promise.all([
      buscarVeiculo(id), categoriasPermitidasVeiculoService.get(id), detalhesExtrasVeiculoService.get(id),
      carregarFotosServidor(id).catch(() => ({} as FotosForm)),
      carregarPosicoes().catch(() => [] as PosicaoFotoVeiculo[]),
    ])
      .then(([v, cats, extras, servidor, pos]) => {
        urlsCriadas.current.push(...Object.values(servidor).filter((u): u is string => !!u));
        setNoServidor(Object.fromEntries(Object.keys(servidor).map((t) => [t, true])));
        setPosicoes(pos);
        // Foto do servidor prevalece; a antiga só do navegador entra onde o servidor não tem
        // (e é enviada ao servidor no próximo salvamento). A principal é o fotoUrl do veículo.
        const princ = posicaoPrincipal(pos);
        const fotos: FotosForm = { ...fotosLegadas(extras), ...servidor, ...(princ ? { [princ.tipo]: v.fotoUrl ?? "" } : {}) };
        setVeiculo(v);
        setInitialValue({
          placa: v.placa, renavam: v.renavam ?? "", chassi: v.chassi ?? "", marca: v.marca, modelo: v.modelo,
          versao: extras.versao, anoFabricacao: String(v.ano), anoModelo: extras.anoModelo || String(v.ano), cor: v.cor,
          quantidadePortas: extras.quantidadePortas, quantidadeLugares: extras.quantidadeLugares,
          arCondicionado: extras.arCondicionado, portaMalasGrande: extras.portaMalasGrande, acessibilidade: extras.acessibilidade,
          motoristaId: v.motoristaId ?? "",
          categorias: { economico: cats.economico, executivo: cats.executivo, suv: cats.suv, taxi: cats.taxi, moto: cats.moto },
          serviceCategoryId: v.serviceCategoryId ?? "",
          fotos,
        });
      });
  }, [id]);


  const handleSubmit = async (values: VeiculoFormValues) => {
    if (!id) return;
    const categoriaChave = (["economico", "executivo", "suv", "taxi", "moto"] as const).find((k) => values.categorias[k]) ?? "economico";
    let atualizado: Veiculo | null;
    try {
      atualizado = await atualizarVeiculo(id, {
        placa: values.placa, marca: values.marca, modelo: values.modelo, ano: Number(values.anoFabricacao) || veiculo?.ano,
        cor: values.cor, renavam: values.renavam || undefined, chassi: values.chassi || undefined,
        categoria: CATEGORIA_BACKEND[categoriaChave],
        // Só manda se mudou; removida vai como null (antes "remover" não tinha efeito).
        fotoUrl: principal && (values.fotos[principal.tipo] ?? "") !== (initialValue?.fotos?.[principal.tipo] ?? "")
          ? values.fotos[principal.tipo] || null
          : undefined,
        serviceCategoryId: values.serviceCategoryId || undefined,
      });
    } catch (e: any) {
      toast({ variant: "destructive", title: "Erro ao salvar", description: e?.response?.data?.message ?? "Não foi possível atualizar o veículo. Tente novamente." });
      return;
    }
    if (!atualizado) {
      toast({ variant: "destructive", title: "Erro ao salvar", description: "Não foi possível atualizar o veículo. Tente novamente." });
      return;
    }
    setVeiculo(atualizado);

    // Fotos logo após o cadastro: um vínculo de motorista recusado (abaixo) não pode descartá-las.
    const falhasFotos = await sincronizarFotos(id, posicoes, values.fotos, initialValue?.fotos ?? {}, noServidor);
    // Novo ponto de partida: o que está no formulário agora é o "original" do próximo salvamento.
    setInitialValue((atual) => ({ ...atual, fotos: { ...values.fotos } }));
    if (!falhasFotos.length) {
      setNoServidor(Object.fromEntries(posicoes.filter((p) => !p.principal).map((p) => [p.tipo, !!values.fotos[p.tipo]])));
    }

    if (values.motoristaId && values.motoristaId !== veiculo?.motoristaId) {
      try {
        const comMotorista = await vincularMotorista(id, values.motoristaId);
        setVeiculo(comMotorista);
      } catch (e: any) {
        // V-13: nunca engolir o erro — 403 (tenant), 404 (motorista), 409 (dupla-atribuição/inapto).
        const m = e?.response?.data?.message;
        toast({ variant: "warning", title: "Veículo salvo, vínculo não", description: Array.isArray(m) ? m.join(" · ") : (m ?? "Não foi possível vincular o motorista.") });
        return;
      }
    }

    await categoriasPermitidasVeiculoService.update(id, values.categorias);
    await detalhesExtrasVeiculoService.update(id, {
      versao: values.versao, anoModelo: values.anoModelo,
      quantidadePortas: values.quantidadePortas, quantidadeLugares: values.quantidadeLugares,
      arCondicionado: values.arCondicionado, portaMalasGrande: values.portaMalasGrande, acessibilidade: values.acessibilidade,
      // Fotos antigas do navegador só saem daqui depois de chegarem ao servidor.
      ...(falhasFotos.length ? {} : SEM_FOTOS_LEGADAS),
    });
    await atividadesVeiculoService.registrar({ veiculoId: id, veiculoPlaca: values.placa, tipo: "ALTERACAO", descricao: "Dados cadastrais atualizados." });
    if (falhasFotos.length) {
      toast({ variant: "warning", title: "Dados salvos, algumas fotos não", description: `Não foi possível enviar: ${falhasFotos.join(", ")}. Tente salvar novamente.` });
      return;
    }
    toast({ variant: "success", title: "Veículo atualizado", description: "As alterações foram salvas com sucesso." });
  };

  const handleAtivar = async () => {
    if (!veiculo) return;
    try {
      const atualizado = await ativarVeiculo(veiculo.id);
      setVeiculo(atualizado);
      toast({ variant: "success", title: "Veículo ativado", description: `${atualizado.placa} agora está ativo.` });
    } catch (e: any) {
      // V-13: mostra o erro real — 403 (bloqueio da Matriz), 400 (transição inválida).
      const m = e?.response?.data?.message;
      toast({ variant: "destructive", title: "Não foi possível ativar", description: Array.isArray(m) ? m.join(" · ") : (m ?? "Tente novamente em instantes.") });
    }
  };

  const confirmarAcao = async (motivo: string) => {
    if (!veiculo || !tipoAcao) return;
    const alvo = veiculo;
    let ok = true;
    if (tipoAcao === "BLOQUEAR") {
      try {
        setVeiculo(await bloquearVeiculo(alvo.id, motivo));
      } catch (e: any) {
        ok = false;
        const m = e?.response?.data?.message;
        toast({ variant: "destructive", title: "Bloqueio não concluído", description: Array.isArray(m) ? m.join(" · ") : (m ?? "Não foi possível bloquear o veículo.") });
      }
    }
    if (ok) {
      await disciplinaVeiculoService.create({
        veiculoId: alvo.id, veiculoPlaca: alvo.placa, tipo: tipoAcao === "BLOQUEAR" ? "BLOQUEIO_PERMANENTE" : "SUSPENSAO",
        motivo, observacoes: "", dataInicial: new Date().toISOString().slice(0, 10), dataFinal: null,
      });
      await atividadesVeiculoService.registrar({ veiculoId: alvo.id, veiculoPlaca: alvo.placa, tipo: tipoAcao === "BLOQUEAR" ? "BLOQUEIO" : "SUSPENSAO", descricao: motivo });
      toast({ variant: "success", title: tipoAcao === "BLOQUEAR" ? "Veículo bloqueado" : "Veículo suspenso", description: `${alvo.placa} — motivo registrado.` });
    }
  };

  const handleExcluir = async () => {
    if (!veiculo || !window.confirm(`Excluir o veículo "${veiculo.placa}"? Esta ação não pode ser desfeita.`)) return;
    try {
      await removerVeiculo(veiculo.id);
      toast({ variant: "success", title: "Veículo excluído", description: `${veiculo.placa} foi removido.` });
      navigate("/veiculos/lista");
    } catch {
      toast({ variant: "destructive", title: "Erro ao excluir", description: "Não foi possível excluir o veículo." });
    }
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
