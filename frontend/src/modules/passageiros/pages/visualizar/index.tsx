import React, { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Activity, CalendarClock, Edit3, IdCard, MapPin, Phone, Route as RouteIcon, Star } from "lucide-react";
import { buscarPassageiro, Passageiro, gerarAcessoAppPassageiro } from "../../../../services/passageiros.service";
import { BotaoGerarAcessoApp } from "../../../../components/CredenciaisAcessoApp";
import { PassageirosTopNav, PassageiroStatusBadge, StarRating } from "../../components/shared";
import { BotaoVoltar, Campo, GrupoCampos, Indicador, PerfilCabecalho, dataBR, mensagemErroPerfil } from "../../../../components/PerfilPessoa";
import { useCarregamento } from "../../../../hooks/useCarregamento";

const LISTA = "/passageiros/lista";
const TIPO = "PASSAGEIRO" as const;

// Dados completos do cadastro do passageiro — somente leitura, só com os campos
// que existem em `Passageiro` (nada inventado; edição continua em /editar).
const VisualizarPassageiro: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [passageiro, setPassageiro] = useState<Passageiro | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const { loading } = useCarregamento(() => {
    if (!id) return;
    setErro(null);
    return buscarPassageiro(id).then(setPassageiro).catch((e) => { setPassageiro(null); setErro(mensagemErroPerfil(e, "passageiro")); });
  }, [id]);

  const cabecalho = (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        <BotaoVoltar lista={LISTA} rotulo="Voltar para Passageiros" />
        <h1 className="text-2xl font-bold text-white">Detalhes do Passageiro</h1>
        <p className="text-sm text-neutral-400">Dados registrados no cadastro do passageiro.</p>
      </div>
      {passageiro && (
        <div className="flex flex-wrap gap-2">
          <BotaoGerarAcessoApp
            perfil="PASSAGEIRO"
            temConta={!!passageiro.userId}
            gerar={() => gerarAcessoAppPassageiro(passageiro.id)}
            onGerado={() => { if (!passageiro.userId) buscarPassageiro(passageiro.id).then(setPassageiro).catch(() => undefined); }}
          />
          <button onClick={() => navigate(`/passageiros/${passageiro.id}/editar`)} className="inline-flex items-center gap-1.5 self-start rounded-lg bg-[#0055FF] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] sm:self-auto">
            <Edit3 size={15} /> Editar
          </button>
        </div>
      )}
    </div>
  );

  if (loading) return <div className="space-y-8 p-6 text-white">{cabecalho}<PassageirosTopNav /><p className="text-sm text-neutral-500">Carregando passageiro...</p></div>;
  if (!passageiro) {
    return (
      <div className="space-y-8 p-6 text-white">
        {cabecalho}
        <PassageirosTopNav />
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-6 text-sm text-neutral-400">
          {erro ?? "Passageiro não encontrado."}
        </div>
      </div>
    );
  }

  const p = passageiro;
  return (
    <div className="space-y-8 p-6 text-white">
      {cabecalho}
      <PassageirosTopNav />

      <PerfilCabecalho
        tipo="PASSAGEIRO"
        nome={p.name}
        email={p.email}
        fotoUrl={p.profilePhotoUrl}
        selos={<><PassageiroStatusBadge status={p.status} /><StarRating value={p.rating} /></>}
      />

      {/* Sem "Saldo": `passageiros.balance` é coluna morta que a API não devolve (carteira real = wallets). */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Indicador icone={<RouteIcon size={18} />} cor="#3C82FF" rotulo="Corridas" valor={p.totalRides.toLocaleString("pt-BR")} detalhe="total na plataforma" />
        <Indicador icone={<Star size={18} />} cor="#F59E0B" rotulo="Avaliação" valor={Number(p.rating ?? 0).toFixed(1)} detalhe="média recebida dos motoristas" />
        <Indicador icone={<CalendarClock size={18} />} cor="#A855F7" rotulo="Última corrida" valor={p.totalRides === 0 && !p.lastRideAt ? "Nenhuma" : dataBR(p.lastRideAt)} detalhe={`cadastrado em ${dataBR(p.createdAt)}`} />
      </div>

      {p.blockReason && (
        <div className="rounded-xl border border-red-800/40 bg-red-950/20 p-3.5 text-sm text-red-300">
          <span className="font-semibold">Motivo do bloqueio/suspensão:</span> {p.blockReason}
        </div>
      )}

      <GrupoCampos tipo={TIPO} icone={<IdCard size={15} />} titulo="Dados pessoais">
        <Campo rotulo="Nome" valor={p.name} />
        <Campo rotulo="CPF" valor={p.cpf} />
        <Campo rotulo="Data de nascimento" valor={dataBR(p.birthDate)} />
      </GrupoCampos>

      <GrupoCampos tipo={TIPO} icone={<Phone size={15} />} titulo="Contato">
        <Campo rotulo="Telefone" valor={p.phone} />
        <Campo rotulo="E-mail" valor={p.email} umaLinha className="sm:col-span-2" />
      </GrupoCampos>

      <GrupoCampos tipo={TIPO} icone={<MapPin size={15} />} titulo="Endereço">
        <Campo rotulo="CEP" valor={p.zipCode} />
        <Campo rotulo="Logradouro" valor={p.address} className="sm:col-span-2" />
        <Campo rotulo="Número" valor={p.addressNumber} />
        <Campo rotulo="Complemento" valor={p.addressComplement} />
        <Campo rotulo="Bairro" valor={p.neighborhood} />
        <Campo rotulo="Cidade" valor={p.city} />
        <Campo rotulo="Estado" valor={p.state} />
        <Campo rotulo="País" valor={p.country} />
      </GrupoCampos>

      <GrupoCampos tipo={TIPO} icone={<Activity size={15} />} titulo="Atividade na plataforma">
        <Campo rotulo="Situação" valor={<PassageiroStatusBadge status={p.status} />} />
        <Campo rotulo="Avaliação" valor={<StarRating value={p.rating} />} />
        <Campo rotulo="Total de corridas" valor={p.totalRides.toLocaleString("pt-BR")} />
        <Campo rotulo="Última corrida" valor={dataBR(p.lastRideAt)} />
        <Campo rotulo="Código de indicação" valor={p.referralCode} />
        <Campo rotulo="Indicado por" valor={p.referredBy} />
      </GrupoCampos>

      <GrupoCampos tipo={TIPO} icone={<CalendarClock size={15} />} titulo="Registro">
        <Campo rotulo="Cadastrado em" valor={dataBR(p.createdAt)} />
        <Campo rotulo="Última atualização" valor={dataBR(p.updatedAt)} />
      </GrupoCampos>
    </div>
  );
};

export default VisualizarPassageiro;
