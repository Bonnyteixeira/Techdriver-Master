import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Eye, Pencil, Lock, Ban, RefreshCw, Trash2, Loader2 } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Badge } from "../../../components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../components/ui/table";
import { listFranchises, activateTenant, suspendTenant, blockTenant, deleteTenant } from "../../../services/franchisees.service";
import type { Tenant, TenantStatus } from "../../../services/franchisees.service";
import { fmtDateTime } from "../../../lib/utils";

const STATUS_VARIANT: Record<TenantStatus, "success" | "warning" | "destructive" | "outline" | "secondary"> = {
  ATIVO: "success",
  PENDENTE: "warning",
  EM_ANALISE: "warning",
  SUSPENSO: "destructive",
  BLOQUEADO: "outline",
  ENCERRADO: "secondary",
};

const STATUS_LABEL: Record<TenantStatus, string> = {
  ATIVO: "Ativa",
  PENDENTE: "Pendente",
  EM_ANALISE: "Em Análise",
  SUSPENSO: "Suspensa",
  BLOQUEADO: "Bloqueada",
  ENCERRADO: "Encerrada",
};

const TIPO_LABEL: Record<Tenant["tenantType"], string> = {
  PROPRIA: "Unidade Própria",
  FRANQUIA: "Franquia",
  WHITE_LABEL: "White Label",
};

const ListagemFranquias: React.FC = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [franquias, setFranquias] = useState<Tenant[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [franquiaParaExcluir, setFranquiaParaExcluir] = useState<Tenant | null>(null);
  const [processando, setProcessando] = useState<string | null>(null);

  const carregar = async () => {
    setLoading(true);
    setErro(null);
    try {
      const result = await listFranchises({ page: 1, limit: 200 });
      setFranquias(result.data);
      setTotal(result.meta?.total ?? result.data.length);
    } catch {
      setErro("Não foi possível carregar as franquias. Verifique sua conexão com o servidor.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void carregar();
  }, []);

  const confirmarExclusao = async () => {
    if (!franquiaParaExcluir) return;
    setProcessando(franquiaParaExcluir.id);
    try {
      await deleteTenant(franquiaParaExcluir.id);
      setFranquias((current) => current.filter((f) => f.id !== franquiaParaExcluir.id));
      setTotal((t) => t - 1);
    } finally {
      setProcessando(null);
      setFranquiaParaExcluir(null);
    }
  };

  const ativar = async (id: string) => {
    setProcessando(id);
    try {
      const atualizada = await activateTenant(id);
      setFranquias((current) => current.map((f) => (f.id === id ? atualizada : f)));
    } finally {
      setProcessando(null);
    }
  };

  const suspender = async (id: string) => {
    const reason = window.prompt("Motivo da suspensão:");
    if (reason === null || reason.trim() === "") return;
    setProcessando(id);
    try {
      const atualizada = await suspendTenant(id, reason.trim());
      setFranquias((current) => current.map((f) => (f.id === id ? atualizada : f)));
    } finally {
      setProcessando(null);
    }
  };

  const bloquear = async (id: string) => {
    const reason = window.prompt("Motivo do bloqueio:");
    if (reason === null || reason.trim() === "") return;
    setProcessando(id);
    try {
      const atualizada = await blockTenant(id, reason.trim());
      setFranquias((current) => current.map((f) => (f.id === id ? atualizada : f)));
    } finally {
      setProcessando(null);
    }
  };

  const filteredFranquias = useMemo(
    () =>
      franquias.filter((franquia) =>
        franquia.name.toLowerCase().includes(search.toLowerCase()) ||
        (franquia.city ?? "").toLowerCase().includes(search.toLowerCase()) ||
        (franquia.state ?? "").toLowerCase().includes(search.toLowerCase())
      ),
    [search, franquias]
  );

  const totals = useMemo(() => {
    const ativos = franquias.filter((item) => item.status === "ATIVO").length;
    const pendentes = franquias.filter((item) => item.status === "PENDENTE" || item.status === "EM_ANALISE").length;
    const suspensas = franquias.filter((item) => item.status === "SUSPENSO" || item.status === "BLOQUEADO").length;
    return { ativos, pendentes, suspensas };
  }, [franquias]);

  return (
    <div className="px-6 pb-6 pt-2 text-white space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-neutral-400">Módulo Franquias</p>
          <h1 className="text-2xl font-bold tracking-tight">Gestão de Franquias</h1>
          <p className="mt-1 text-sm text-neutral-400 max-w-2xl">
            Controle centralizado de operações e ativação de novas franquias em ambiente multi-tenant.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar franquia, cidade ou estado"
            className="w-full sm:w-72 rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-sm text-white placeholder:text-neutral-500 focus:border-blue-600 focus:outline-none"
          />
          <Button variant="default" onClick={() => navigate("/franquias/novo")}>
            <Plus size={16} /> Nova Franquia
          </Button>
        </div>
      </div>

      {erro && (
        <div className="rounded-xl border border-red-800/40 bg-red-950/20 p-4 text-sm text-red-300">
          {erro} <button className="font-semibold underline" onClick={() => void carregar()}>Tentar novamente</button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Total de Franquias", value: total, color: "text-blue-400" },
          { label: "Franquias Ativas", value: totals.ativos, color: "text-emerald-400" },
          { label: "Pendentes / Em Análise", value: totals.pendentes, color: "text-yellow-400" },
          { label: "Suspensas / Bloqueadas", value: totals.suspensas, color: "text-red-400" },
        ].map((card) => (
          <Card key={card.label} className="border-neutral-800">
            <CardHeader className="p-3 space-y-0.5">
              <CardTitle className={`text-base leading-tight ${card.color}`}>{card.value}</CardTitle>
              <CardDescription className="text-[11px] leading-tight">{card.label}</CardDescription>
            </CardHeader>
          </Card>
        ))}
      </div>

      <Card className="border-neutral-800">
        <CardHeader className="p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Lista de Franquias</CardTitle>
              <CardDescription className="text-xs">Veja o panorama de unidades, status e progresso de ativação.</CardDescription>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setSearch("")}>Limpar filtro</Button>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto p-4 pt-0">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-neutral-400">
              <Loader2 size={16} className="animate-spin" /> Carregando franquias...
            </div>
          ) : (
            <Table className="min-w-full">
              <TableHeader>
                <TableRow>
                  <TableHead className="whitespace-nowrap">Nome</TableHead>
                  <TableHead className="whitespace-nowrap">Tipo de Unidade</TableHead>
                  <TableHead className="whitespace-nowrap">Cidade</TableHead>
                  <TableHead className="whitespace-nowrap">Estado</TableHead>
                  <TableHead className="whitespace-nowrap">Contato</TableHead>
                  <TableHead className="whitespace-nowrap">Status</TableHead>
                  <TableHead className="whitespace-nowrap">Data de Cadastro</TableHead>
                  <TableHead className="text-right whitespace-nowrap">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredFranquias.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-8 text-neutral-400">
                      Nenhuma franquia encontrada. Ajuste o filtro ou crie uma nova franquia.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredFranquias.map((franquia) => (
                    <TableRow key={franquia.id}>
                      <TableCell className="font-semibold text-white">{franquia.name}</TableCell>
                      <TableCell>{TIPO_LABEL[franquia.tenantType]}</TableCell>
                      <TableCell>{franquia.city ?? "—"}</TableCell>
                      <TableCell>{franquia.state ?? "—"}</TableCell>
                      <TableCell className="text-neutral-400">{franquia.contactEmail}</TableCell>
                      <TableCell>
                        <Badge variant={STATUS_VARIANT[franquia.status]}>{STATUS_LABEL[franquia.status]}</Badge>
                      </TableCell>
                      <TableCell>{fmtDateTime(franquia.createdAt)}</TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="sm" variant="outline" disabled={processando === franquia.id}>
                              {processando === franquia.id ? <Loader2 size={14} className="animate-spin" /> : "Ações"}
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent>
                            <DropdownMenuItem onClick={() => navigate(`/franquias/${franquia.id}`)}>
                              <Eye size={16} /> Visualizar
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => navigate(`/franquias/${franquia.id}?tab=modulos`)}>
                              <Pencil size={16} /> Editar Módulos
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {franquia.status !== "ATIVO" && (
                              <DropdownMenuItem onClick={() => void ativar(franquia.id)}>
                                <RefreshCw size={16} /> Ativar
                              </DropdownMenuItem>
                            )}
                            {franquia.status === "ATIVO" && (
                              <DropdownMenuItem onClick={() => void suspender(franquia.id)}>
                                <Lock size={16} /> Suspender
                              </DropdownMenuItem>
                            )}
                            {franquia.status !== "BLOQUEADO" && (
                              <DropdownMenuItem onClick={() => void bloquear(franquia.id)}>
                                <Ban size={16} /> Bloquear
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => setFranquiaParaExcluir(franquia)} className="text-red-400 focus:text-red-300">
                              <Trash2 size={16} /> Excluir
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!franquiaParaExcluir} onOpenChange={(open) => { if (!open) setFranquiaParaExcluir(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir franquia</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir <span className="font-semibold text-white">{franquiaParaExcluir?.name}</span>? Essa ação encerra a operação (soft delete) e não pode ser desfeita pela interface.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setFranquiaParaExcluir(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={() => void confirmarExclusao()}>
              <Trash2 size={16} /> Excluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ListagemFranquias;
