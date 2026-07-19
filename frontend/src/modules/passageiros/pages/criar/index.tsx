import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle } from "lucide-react";
import PassageiroForm, { PassageiroFormValues } from "../PassageiroForm";
import { criarPassageiro, ativarPassageiro } from "../../../../services/passageiros.service";
import { atividadesPassageirosService } from "../../../../services/passageiros-mock.service";
import { PassageirosPageHeader, PassageirosTopNav } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";

const NovoPassageiro: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const [saved, setSaved] = useState(false);
  const [franquiaDestino, setFranquiaDestino] = useState("");
  const [erro, setErro] = useState("");

  const tenantIdDestino = rede.isMaster ? (franquiaDestino || rede.tenantId) : rede.tenantId;

  const handleSubmit = async (values: PassageiroFormValues) => {
    setErro("");
    if (!tenantIdDestino) {
      setErro("Selecione a franquia de cadastro antes de salvar.");
      return;
    }
    const enderecoCompleto = [values.address, values.numero].filter(Boolean).join(", ");
    const criado = await criarPassageiro({
      tenantId: tenantIdDestino,
      name: values.name,
      email: values.email,
      phone: values.phone || undefined,
      cpf: values.cpf || undefined,
      birthDate: values.birthDate || undefined,
      address: enderecoCompleto || undefined,
      city: values.city || undefined,
      state: values.state || undefined,
      zipCode: values.zipCode || undefined,
    });

    if (values.status === "ATIVO") {
      await ativarPassageiro(criado.id).catch(() => null);
    }

    await atividadesPassageirosService.registrar({ passageiroId: criado.id, passageiroNome: criado.name, tipo: "CADASTRO", descricao: "Passageiro cadastrado manualmente pela franquia." });

    setSaved(true);
    setTimeout(() => navigate("/passageiros/lista"), 1400);
  };

  if (saved) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <CheckCircle size={52} className="text-emerald-400" />
        <h2 className="text-2xl font-bold text-white">Passageiro cadastrado com sucesso!</h2>
        <p className="text-sm text-neutral-400">O novo passageiro já está disponível na plataforma.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-6 text-white">
      <PassageirosPageHeader title="Novo Passageiro" subtitle="Cadastro manual realizado pela franquia." back />
      <PassageirosTopNav />
      <RedeVisaoBar />

      {rede.isMaster && (
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-amber-800/40 bg-amber-950/20 px-3.5 py-2.5">
          <span className="text-xs uppercase tracking-[0.15em] text-amber-400">Franquia de Cadastro (obrigatório)</span>
          <select value={franquiaDestino || rede.tenantId || ""} onChange={(e) => setFranquiaDestino(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Selecione a franquia</option>
            {rede.tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
      )}

      {erro && <div className="rounded-lg border border-red-800/40 bg-red-950/20 p-3 text-sm text-red-300">{erro}</div>}

      <div className="mx-auto max-w-5xl">
        <PassageiroForm onSubmit={handleSubmit} onCancel={() => navigate("/passageiros/lista")} submitLabel="Cadastrar Passageiro" />
      </div>
    </div>
  );
};

export default NovoPassageiro;
