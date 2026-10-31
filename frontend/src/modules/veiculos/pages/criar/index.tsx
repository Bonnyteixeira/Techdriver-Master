import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle } from "lucide-react";
import VeiculoForm, { VeiculoFormValues, CATEGORIA_BACKEND } from "../VeiculoForm";
import { criarVeiculo, vincularMotorista } from "../../../../services/veiculos.service";
import { categoriasPermitidasVeiculoService, detalhesExtrasVeiculoService, atividadesVeiculoService } from "../../../../services/veiculos-mock.service";
import { VeiculosPageHeader, VeiculosTopNav } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import AvisoFranquiaObrigatoria from "../../../../components/AvisoFranquiaObrigatoria";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useToast } from "../../../../components/ui/toast";
import { carregarPosicoes, posicaoPrincipal, SEM_FOTOS_LEGADAS, sincronizarFotos } from "../../components/fotos";

const NovoVeiculo: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const { toast } = useToast();
  const [saved, setSaved] = useState(false);
  const [erro, setErro] = useState("");

  const handleSubmit = async (values: VeiculoFormValues) => {
    setErro("");
    if (!rede.tenantId) {
      setErro("Selecione uma franquia específica em \"Visualização da Rede\" antes de cadastrar um veículo.");
      return;
    }
    const categoriaChave = (["economico", "executivo", "suv", "taxi", "moto"] as const).find((k) => values.categorias[k]) ?? "economico";
    const posicoes = await carregarPosicoes().catch(() => []);
    const principal = posicaoPrincipal(posicoes);

    let criado;
    try {
      criado = await criarVeiculo({
        tenantId: rede.tenantId,
        placa: values.placa,
        marca: values.marca,
        modelo: values.modelo,
        ano: Number(values.anoFabricacao) || new Date().getFullYear(),
        cor: values.cor,
        renavam: values.renavam || undefined,
        chassi: values.chassi || undefined,
        categoria: CATEGORIA_BACKEND[categoriaChave],
        serviceCategoryId: values.serviceCategoryId || undefined,
        fotoUrl: (principal && values.fotos[principal.tipo]) || undefined,
      });
    } catch (e: any) {
      // V-13: mostra o erro real (409 placa/RENAVAM/chassi, 400 tenant/categoria).
      const m = e?.response?.data?.message;
      setErro(Array.isArray(m) ? m.join(" · ") : (m ?? "Não foi possível cadastrar o veículo. Tente novamente."));
      return;
    }

    // Fotos adicionais → galeria no servidor (antes ficavam só no localStorage deste navegador).
    // Antes do vínculo: um vínculo recusado não pode descartar as fotos.
    const falhasFotos = await sincronizarFotos(criado.id, posicoes, values.fotos, {}, {});

    if (values.motoristaId) {
      try {
        await vincularMotorista(criado.id, values.motoristaId);
      } catch (e: any) {
        const m = e?.response?.data?.message;
        setErro(`Veículo cadastrado, mas o vínculo falhou: ${Array.isArray(m) ? m.join(" · ") : (m ?? "não foi possível vincular o motorista.")}`);
        return;
      }
    }

    await categoriasPermitidasVeiculoService.update(criado.id, values.categorias);
    await detalhesExtrasVeiculoService.update(criado.id, {
      versao: values.versao, anoModelo: values.anoModelo,
      quantidadePortas: values.quantidadePortas, quantidadeLugares: values.quantidadeLugares,
      arCondicionado: values.arCondicionado, portaMalasGrande: values.portaMalasGrande, acessibilidade: values.acessibilidade,
      ...SEM_FOTOS_LEGADAS,
    });
    await atividadesVeiculoService.registrar({ veiculoId: criado.id, veiculoPlaca: criado.placa, tipo: "CADASTRO", descricao: "Veículo cadastrado manualmente pela franquia." });

    if (falhasFotos.length) {
      // O veículo existe: segue para a edição (reenviar daqui criaria um duplicado → 409 de placa).
      toast({ variant: "warning", title: "Veículo cadastrado, algumas fotos não", description: `Não foi possível enviar: ${falhasFotos.join(", ")}. Envie novamente na edição.` });
      navigate(`/veiculos/${criado.id}/editar`);
      return;
    }

    setSaved(true);
    setTimeout(() => navigate("/veiculos/lista"), 1400);
  };

  if (saved) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <CheckCircle size={52} className="text-emerald-400" />
        <h2 className="text-2xl font-bold text-white">Veículo cadastrado com sucesso!</h2>
        <p className="text-sm text-neutral-400">O novo veículo já está disponível na plataforma.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-6 text-white">
      <VeiculosPageHeader title="Novo Veículo" subtitle="Cadastro realizado pela franquia." back />
      <VeiculosTopNav />
      <RedeVisaoBar />

      {rede.isMaster && !rede.tenantId && <AvisoFranquiaObrigatoria />}

      {erro && <div className="rounded-lg border border-red-800/40 bg-red-950/20 p-3 text-sm text-red-300">{erro}</div>}

      <div className="mx-auto max-w-5xl">
        <VeiculoForm onSubmit={handleSubmit} onCancel={() => navigate("/veiculos/lista")} submitLabel="Cadastrar Veículo" />
      </div>
    </div>
  );
};

export default NovoVeiculo;
