import React, { useState } from "react";
import { Loader2, ArrowRightLeft, AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { Textarea } from "../../../components/ui/textarea";
import { transferFranchiseOwnership } from "../../../services/franchisees.service";
import type { Tenant, TransferOwnershipResult } from "../../../services/franchisees.service";

// Mesma máscara do wizard de cadastro (Cadastro.tsx) — "#" = dígito.
const mascarar = (valor: string, mascara: string) => {
  const digitos = valor.replace(/\D/g, "");
  let saida = "";
  let i = 0;
  for (const c of mascara) {
    if (i >= digitos.length) break;
    if (c === "#") { saida += digitos[i]; i += 1; } else saida += c;
  }
  return saida;
};
const MASCARA_CNPJ = "##.###.###/####-##";
const MASCARA_CPF = "###.###.###-##";

const SENHA_FORTE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{12,}$/;
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const mensagemErro = (err: any, padrao: string): string => {
  const msg = err?.response?.data?.message;
  if (Array.isArray(msg)) return msg.join(" · ");
  return msg ?? padrao;
};

const Secao: React.FC<{ titulo: string; children: React.ReactNode }> = ({ titulo, children }) => (
  <div className="space-y-3">
    <p className="text-xs uppercase tracking-[0.18em] text-neutral-500">{titulo}</p>
    <div className="grid gap-3 sm:grid-cols-2">{children}</div>
  </div>
);

// ─── Transferir para outro proprietário ─────────────────────────────────────

const transferenciaVazia = {
  legalName: "", document: "", stateRegistration: "", municipalRegistration: "",
  legalRepName: "", legalRepCpf: "", legalRepRg: "", legalRepEmail: "", legalRepPhone: "",
  adminName: "", adminEmail: "", adminPhone: "", adminPassword: "",
  motivo: "", confirmacao: "",
};

export const TransferirFranquiaDialog: React.FC<{
  franquia: Tenant;
  aberto: boolean;
  onFechar: () => void;
  onTransferida: (r: TransferOwnershipResult) => void;
}> = ({ franquia, aberto, onFechar, onTransferida }) => {
  const [f, setF] = useState(transferenciaVazia);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<TransferOwnershipResult | null>(null);

  // Ao (re)abrir, o formulário volta limpo. Ajuste de estado no render (padrão
  // do React para "resetar quando a prop muda"), não num effect.
  const [abertoAntes, setAbertoAntes] = useState(aberto);
  if (aberto !== abertoAntes) {
    setAbertoAntes(aberto);
    if (aberto) { setF(transferenciaVazia); setErro(null); setResultado(null); }
  }

  const set = (k: keyof typeof transferenciaVazia) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const setMascara = (k: keyof typeof transferenciaVazia, m: string) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: mascarar(e.target.value, m) }));

  // "Mesma pessoa" — o responsável legal costuma ser também o admin do painel.
  const copiarResponsavel = () => setF((p) => ({ ...p, adminName: p.legalRepName, adminEmail: p.legalRepEmail, adminPhone: p.legalRepPhone }));

  const transferir = async () => {
    setErro(null);
    if (!f.legalName.trim() || f.document.replace(/\D/g, "").length < 11) return setErro("Informe razão social e CNPJ do novo proprietário.");
    if (!f.legalRepName.trim() || f.legalRepCpf.replace(/\D/g, "").length !== 11) return setErro("Informe nome e CPF do responsável legal.");
    if (!EMAIL_OK.test(f.legalRepEmail.trim())) return setErro("E-mail do responsável legal inválido.");
    if (!f.adminName.trim() || !EMAIL_OK.test(f.adminEmail.trim())) return setErro("Informe nome e e-mail válidos do novo administrador do painel.");
    if (!SENHA_FORTE.test(f.adminPassword)) return setErro("Senha temporária: mínimo 12 caracteres, com maiúscula, minúscula, número e símbolo (@$!%*?&).");
    if (f.confirmacao.trim().toLowerCase() !== franquia.name.trim().toLowerCase()) return setErro(`Para confirmar, digite exatamente o nome da franquia: ${franquia.name}`);

    const opc = (v: string) => (v.trim() ? v.trim() : undefined);
    setEnviando(true);
    try {
      const r = await transferFranchiseOwnership(franquia.id, {
        novoTitular: {
          legalName: f.legalName.trim(), document: f.document.trim(),
          stateRegistration: opc(f.stateRegistration), municipalRegistration: opc(f.municipalRegistration),
          legalRepName: f.legalRepName.trim(), legalRepCpf: f.legalRepCpf.trim(), legalRepRg: opc(f.legalRepRg),
          legalRepEmail: f.legalRepEmail.trim(), legalRepPhone: opc(f.legalRepPhone),
        },
        admin: { name: f.adminName.trim(), email: f.adminEmail.trim(), phone: opc(f.adminPhone), password: f.adminPassword },
        motivo: opc(f.motivo),
      });
      setResultado(r);
      onTransferida(r);
    } catch (err) {
      setErro(mensagemErro(err, "Não foi possível transferir a franquia."));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && !enviando && onFechar()}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Transferir franquia para outro proprietário</DialogTitle>
          <DialogDescription>
            {franquia.name} passa a pertencer ao novo titular. A operação continua a mesma: cidade, motoristas, passageiros, corridas, financeiro, módulos e contrato de royalty/mensalidade.
          </DialogDescription>
        </DialogHeader>

        {resultado ? (
          <div className="space-y-4 text-sm text-neutral-300">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
              <p className="font-semibold text-emerald-300">Franquia transferida.</p>
              <p className="mt-1">Novo administrador: <span className="font-semibold text-white">{resultado.adminEmail}</span></p>
              <p className="mt-1">
                {resultado.welcomeEmailSent
                  ? "As credenciais de acesso foram enviadas por e-mail ao novo administrador."
                  : "O envio de e-mail está desligado neste ambiente — repasse a senha temporária ao novo administrador."}
              </p>
              <p className="mt-1 break-all text-xs text-neutral-400">Painel: {resultado.painelUrl}</p>
            </div>
            <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
              <p className="font-semibold text-white">Acessos bloqueados do proprietário anterior ({resultado.administradoresBloqueados.length})</p>
              {resultado.administradoresBloqueados.length === 0 ? (
                <p className="mt-1 text-neutral-500">Nenhum administrador ativo havia nesta franquia.</p>
              ) : (
                <ul className="mt-2 space-y-1">
                  {resultado.administradoresBloqueados.map((u) => (
                    <li key={u.id} className="text-neutral-400">{u.name} · {u.email} · {u.role}</li>
                  ))}
                </ul>
              )}
            </div>
            <DialogFooter>
              <Button size="sm" onClick={onFechar}>Concluir</Button>
            </DialogFooter>
          </div>
        ) : (
          <>
            <div className="space-y-6">
              <div className="flex gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                <AlertTriangle size={16} className="shrink-0" />
                <span>
                  Ao confirmar, os administradores atuais desta franquia (administrador, gerente e franqueado) são <strong>bloqueados imediatamente</strong> e
                  perdem o acesso ao painel, inclusive sessões já abertas. Motoristas, passageiros e atendentes não são afetados. A ação fica registrada na Auditoria.
                </span>
              </div>

              <Secao titulo="Nova empresa titular">
                <Input label="Razão social *" value={f.legalName} onChange={set("legalName")} />
                <Input label="CNPJ *" value={f.document} onChange={setMascara("document", MASCARA_CNPJ)} inputMode="numeric" />
                <Input label="Inscrição estadual" value={f.stateRegistration} onChange={set("stateRegistration")} />
                <Input label="Inscrição municipal" value={f.municipalRegistration} onChange={set("municipalRegistration")} />
              </Secao>

              <Secao titulo="Novo responsável legal">
                <Input label="Nome *" value={f.legalRepName} onChange={set("legalRepName")} />
                <Input label="CPF *" value={f.legalRepCpf} onChange={setMascara("legalRepCpf", MASCARA_CPF)} inputMode="numeric" />
                <Input label="RG" value={f.legalRepRg} onChange={set("legalRepRg")} />
                <Input label="E-mail *" type="email" value={f.legalRepEmail} onChange={set("legalRepEmail")} />
                <Input label="Telefone" value={f.legalRepPhone} onChange={set("legalRepPhone")} />
              </Secao>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs uppercase tracking-[0.18em] text-neutral-500">Administrador do painel (novo proprietário)</p>
                  <Button variant="secondary" size="sm" onClick={copiarResponsavel}>Usar dados do responsável</Button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input label="Nome *" value={f.adminName} onChange={set("adminName")} />
                  <Input label="E-mail de login *" type="email" value={f.adminEmail} onChange={set("adminEmail")} />
                  <Input label="Telefone" value={f.adminPhone} onChange={set("adminPhone")} />
                  <Input label="Senha temporária *" type="password" value={f.adminPassword} onChange={set("adminPassword")} autoComplete="new-password" />
                </div>
                <p className="text-xs text-neutral-500">Mínimo 12 caracteres, com maiúscula, minúscula, número e símbolo (@$!%*?&).</p>
              </div>

              <div className="space-y-3">
                <p className="text-xs uppercase tracking-[0.18em] text-neutral-500">Registro</p>
                <Textarea placeholder="Motivo / referência do contrato de cessão (opcional)" value={f.motivo} onChange={set("motivo")} rows={2} />
                <Input label={`Digite "${franquia.name}" para confirmar *`} value={f.confirmacao} onChange={set("confirmacao")} />
              </div>

              {erro && <div className="rounded-xl border border-red-800/40 bg-red-950/20 p-3 text-sm text-red-300">{erro}</div>}
            </div>

            <DialogFooter>
              <Button variant="secondary" size="sm" disabled={enviando} onClick={onFechar}>Cancelar</Button>
              <Button variant="destructive" size="sm" disabled={enviando} onClick={() => void transferir()}>
                {enviando ? <Loader2 size={14} className="animate-spin" /> : <ArrowRightLeft size={14} />} {enviando ? "Transferindo..." : "Transferir franquia"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};
