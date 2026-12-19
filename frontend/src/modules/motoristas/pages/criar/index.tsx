import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle } from "lucide-react";
import MotoristaForm, { MotoristaFormValues } from "../MotoristaForm";
import { criarMotorista, ativarMotorista } from "../../../../services/motoristas.service";
import { categoriasHabilitadasService } from "../../../../services/motoristas-mock.service";
import { MotoristasPageHeader, MotoristasTopNav } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import CredenciaisAcessoApp from "../../../../components/CredenciaisAcessoApp";
import type { AcessoAppCredenciais } from "../../../../services/acesso-app.types";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";

const NovoMotorista: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const [saved, setSaved] = useState(false);
  const [acessoApp, setAcessoApp] = useState<AcessoAppCredenciais | null>(null);
  const [avisoPosCadastro, setAvisoPosCadastro] = useState("");
  const [franquiaDestino, setFranquiaDestino] = useState("");
  const [erro, setErro] = useState("");

  const tenantIdDestino = rede.isMaster ? (franquiaDestino || rede.tenantId) : rede.tenantId;

  const handleSubmit = async (values: MotoristaFormValues) => {
    setErro("");
    if (!tenantIdDestino) {
      setErro("Selecione a franquia de cadastro antes de salvar.");
      return;
    }
    const enderecoCompleto = [values.address, values.numero].filter(Boolean).join(", ");
    let criado;
    try {
      criado = await criarMotorista({
        tenantId: tenantIdDestino,
        name: values.name,
        email: values.email,
        phone: values.phone || undefined,
        cpf: values.cpf,
        birthDate: values.birthDate || undefined,
        cnhNumber: values.cnhNumber || undefined,
        cnhCategory: values.cnhCategory || undefined,
        address: enderecoCompleto || undefined,
        city: values.city || undefined,
        state: values.state || undefined,
        zipCode: values.zipCode || undefined,
      });
    } catch (e: any) {
      // M-16: mostra o erro real do backend (409 CPF/e-mail, 400 tenant inválido) em vez de engolir.
      const m = e?.response?.data?.message;
      setErro(Array.isArray(m) ? m.join(" · ") : (m ?? "Não foi possível cadastrar o motorista. Tente novamente."));
      return;
    }

    // O motorista (e o login do app) já existe a partir daqui — mostra as
    // credenciais mesmo que ativação/categorias falhem logo abaixo.
    setAcessoApp(criado.acessoApp ?? null);
    try {
      if (values.status === "ATIVO") await ativarMotorista(criado.id);
      await categoriasHabilitadasService.update(criado.id, values.categorias);
    } catch (e: any) {
      const m = e?.response?.data?.message;
      setAvisoPosCadastro(`Motorista cadastrado, mas: ${Array.isArray(m) ? m.join(" · ") : (m ?? "não foi possível concluir ativação/categorias.")}`);
    }
    // CADASTRO já é registrado no histórico de atividades pelo próprio backend
    // (MotoristasService.create()).

    setSaved(true);
  };

  if (saved) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <CheckCircle size={52} className="text-emerald-400" />
        <h2 className="text-2xl font-bold text-white">Motorista cadastrado com sucesso!</h2>
        <p className="text-sm text-neutral-400">Ele completa o cadastro pelo app e você aprova aqui no painel.</p>
        {avisoPosCadastro && <div className="w-full max-w-2xl rounded-lg border border-amber-800/40 bg-amber-950/20 p-3 text-sm text-amber-300">{avisoPosCadastro}</div>}
        {acessoApp && <div className="w-full max-w-2xl"><CredenciaisAcessoApp credenciais={acessoApp} perfil="MOTORISTA" /></div>}
        <button type="button" onClick={() => navigate("/motoristas/lista")} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500">
          Ir para a lista de motoristas
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-6 text-white">
      <MotoristasPageHeader title="Novo Motorista" subtitle="Cadastro manual realizado pela franquia." back />
      <MotoristasTopNav />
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
        <MotoristaForm onSubmit={handleSubmit} onCancel={() => navigate("/motoristas/lista")} submitLabel="Cadastrar Motorista" />
      </div>
    </div>
  );
};

export default NovoMotorista;
