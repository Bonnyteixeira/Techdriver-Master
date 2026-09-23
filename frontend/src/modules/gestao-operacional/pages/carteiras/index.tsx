import React, { useEffect, useState } from "react";
import { Search, Wallet as WalletIcon, Lock, Unlock, SlidersHorizontal, Building2, Landmark } from "lucide-react";
import { Input } from "../../../../components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import {
  carteirasService, ResumoMotorista, ResumoFranquia, ResumoMatriz,
} from "../../../../services/gestao-operacional.service";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { GestaoOperacionalPageHeader, GestaoOperacionalTopNav, SectionCard, StatTile, fmtBRL, fmtData } from "../../components/shared";
import { useCarregamento } from "../../../../hooks/useCarregamento";

type AcaoModal = "AJUSTAR" | "BLOQUEAR" | "LIBERAR" | null;

const CarteirasPage: React.FC = () => {
  const rede = useRedeVisao();
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [busca, setBusca] = useState("");
  const [selecionado, setSelecionado] = useState<Motorista | null>(null);
  const [resumo, setResumo] = useState<ResumoMotorista | null>(null);
  const [resumoFranquia, setResumoFranquia] = useState<ResumoFranquia | null>(null);
  const [resumoMatriz, setResumoMatriz] = useState<ResumoMatriz | null>(null);
  const [carregandoResumo, setCarregandoResumo] = useState(false);

  const [modal, setModal] = useState<AcaoModal>(null);
  const [valorForm, setValorForm] = useState("");
  const [motivoForm, setMotivoForm] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    listarMotoristas({ tenantId: rede.tenantId, limit: 100 }).then((r) => setMotoristas(r.data));
  }, [rede.tenantId]);

  useCarregamento(() => {
    if (rede.tenantId) {
      setResumoMatriz(null);
      return carteirasService.resumoFranquia(rede.tenantId).then(setResumoFranquia);
    } else if (rede.isMaster) {
      setResumoFranquia(null);
      return carteirasService.resumoMatriz().then(setResumoMatriz);
    }
  }, [rede.tenantId, rede.isMaster]);

  const motoristasFiltrados = motoristas.filter((m) => m.name.toLowerCase().includes(busca.toLowerCase()) || m.cpf.includes(busca));

  const selecionarMotorista = async (m: Motorista) => {
    setSelecionado(m);
    setCarregandoResumo(true);
    try {
      const r = await carteirasService.resumoMotorista(m.id);
      setResumo(r);
    } finally {
      setCarregandoResumo(false);
    }
  };

  const abrirModal = (acao: AcaoModal) => {
    setValorForm(""); setMotivoForm(""); setModal(acao);
  };

  const confirmarAcao = async () => {
    if (!resumo) return;
    const valor = Number(valorForm.replace(",", "."));
    if (!valor || valor <= 0) return;
    setSalvando(true);
    try {
      if (modal === "AJUSTAR") await carteirasService.ajustarSaldo(resumo.wallet.id, valor, motivoForm || "Ajuste manual");
      if (modal === "BLOQUEAR") await carteirasService.bloquearSaldo(resumo.wallet.id, valor, motivoForm || "Bloqueio manual");
      if (modal === "LIBERAR") await carteirasService.liberarSaldo(resumo.wallet.id, valor);
      const r = await carteirasService.resumoMotorista(resumo.wallet.ownerId);
      setResumo(r);
      setModal(null);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <GestaoOperacionalPageHeader title="Carteiras" subtitle="Saldo disponível, bloqueado e histórico de cada carteira — motorista, franquia e Matriz." />
      <GestaoOperacionalTopNav />
      <RedeVisaoBar />

      {resumoMatriz && (
        <SectionCard title="Carteira Matriz" accent="#C084FC">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatTile icon={<Landmark size={16} />} label="Receita Plataforma" value={fmtBRL(resumoMatriz.receitaPlataforma)} accent="#0055FF" />
            <StatTile icon={<Landmark size={16} />} label="Royalties" value={fmtBRL(resumoMatriz.royalties)} accent="#34D399" />
            <StatTile icon={<Landmark size={16} />} label="Mensalidades" value={fmtBRL(resumoMatriz.mensalidades)} accent="#C084FC" />
          </div>
        </SectionCard>
      )}

      {resumoFranquia && (
        <SectionCard title="Carteira Franquia" accent="#FBBF24">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatTile icon={<Building2 size={16} />} label="Saldo" value={fmtBRL(resumoFranquia.saldo)} accent="#0055FF" />
            <StatTile icon={<Building2 size={16} />} label="Receita Total" value={fmtBRL(resumoFranquia.receitaTotal)} accent="#34D399" />
            <StatTile icon={<Building2 size={16} />} label="Repasses" value={fmtBRL(resumoFranquia.repasses)} accent="#FBBF24" />
            <StatTile icon={<Building2 size={16} />} label="Royalties Pagos" value={fmtBRL(resumoFranquia.royalties)} accent="#C084FC" />
          </div>
        </SectionCard>
      )}

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <SectionCard title="Carteira Motorista" description="Busque por nome ou CPF">
          <div className="relative mb-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" size={15} />
            <Input className="pl-9" placeholder="Buscar motorista..." value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          <div className="max-h-96 space-y-1 overflow-y-auto custom-scrollbar">
            {motoristasFiltrados.map((m) => (
              <button
                key={m.id}
                onClick={() => void selecionarMotorista(m)}
                className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition ${selecionado?.id === m.id ? "border-[#0047DD] bg-[#0055FF]/10 text-white" : "border-neutral-800 bg-neutral-950/60 text-neutral-300 hover:bg-neutral-800"}`}
              >
                <p className="font-semibold">{m.name}</p>
                <p className="text-xs text-neutral-500">{m.cpf}</p>
              </button>
            ))}
            {motoristasFiltrados.length === 0 && <p className="py-6 text-center text-sm text-neutral-500">Nenhum motorista encontrado.</p>}
          </div>
        </SectionCard>

        <SectionCard
          title={selecionado ? `Carteira de ${selecionado.name}` : "Selecione um motorista"}
          accent={resumo ? "#34D399" : undefined}
          actions={resumo && (
            <div className="flex gap-2">
              <button onClick={() => abrirModal("AJUSTAR")} className="flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:bg-neutral-700"><SlidersHorizontal size={13} /> Ajustar</button>
              <button onClick={() => abrirModal("BLOQUEAR")} className="flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:bg-neutral-700"><Lock size={13} /> Bloquear</button>
              <button onClick={() => abrirModal("LIBERAR")} className="flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:bg-neutral-700"><Unlock size={13} /> Liberar</button>
            </div>
          )}
        >
          {!selecionado ? (
            <p className="py-10 text-center text-sm text-neutral-500">Escolha um motorista na lista ao lado.</p>
          ) : carregandoResumo || !resumo ? (
            <p className="py-10 text-center text-sm text-neutral-500">Carregando...</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <StatTile icon={<WalletIcon size={16} />} label="Saldo Disponível" value={fmtBRL(resumo.wallet.balance)} accent="#34D399" />
              <StatTile icon={<Lock size={16} />} label="Saldo Bloqueado" value={fmtBRL(resumo.wallet.balanceBlocked)} accent="#FBBF24" />
              <StatTile icon={<WalletIcon size={16} />} label="Total Recebido" value={fmtBRL(resumo.totalRecebido)} accent="#0055FF" />
              <StatTile icon={<WalletIcon size={16} />} label="Total Sacado" value={fmtBRL(resumo.totalSacado)} accent="#C084FC" />
              <StatTile icon={<WalletIcon size={16} />} label="Último Saque" value={fmtData(resumo.ultimoSaque)} />
              <StatTile icon={<WalletIcon size={16} />} label="Chave Pix" value={resumo.wallet.pixKey ?? "—"} />
            </div>
          )}
        </SectionCard>
      </div>

      <Dialog open={!!modal} onOpenChange={(open) => !open && setModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{modal === "AJUSTAR" ? "Ajustar Saldo" : modal === "BLOQUEAR" ? "Bloquear Saldo" : "Liberar Saldo"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Input label={modal === "AJUSTAR" ? "Valor (negativo debita)" : "Valor"} value={valorForm} onChange={(e) => setValorForm(e.target.value)} placeholder="0,00" />
            {modal !== "LIBERAR" && <Input label="Motivo" value={motivoForm} onChange={(e) => setMotivoForm(e.target.value)} placeholder="Descreva o motivo" />}
          </div>
          <DialogFooter>
            <button onClick={() => setModal(null)} className="rounded-lg border border-neutral-700 px-4 py-2 text-sm text-neutral-300 hover:bg-neutral-800">Cancelar</button>
            <button onClick={() => void confirmarAcao()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Confirmar"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CarteirasPage;
