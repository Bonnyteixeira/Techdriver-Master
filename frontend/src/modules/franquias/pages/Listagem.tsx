import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Eye, Copy, Lock, ShieldCheck, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Badge } from "../../../components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../components/ui/table";
import { franquias as franquiasIniciais } from "../data";
import type { Franquia } from "../data";

const statusVariant = (status: string) => {
  switch (status) {
    case "Ativa":
      return "success";
    case "Pendente":
      return "warning";
    case "Suspensa":
      return "destructive";
    case "Bloqueada":
      return "outline";
    default:
      return "secondary";
  }
};

const formatCurrency = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const ListagemFranquias: React.FC = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [franquias, setFranquias] = useState<Franquia[]>(franquiasIniciais);
  const [franquiaParaExcluir, setFranquiaParaExcluir] = useState<Franquia | null>(null);

  const confirmarExclusao = () => {
    if (!franquiaParaExcluir) return;
    setFranquias((current) => current.filter((f) => f.id !== franquiaParaExcluir.id));
    setFranquiaParaExcluir(null);
  };

  const filteredFranquias = useMemo(
    () =>
      franquias.filter((franquia) =>
        franquia.nome.toLowerCase().includes(search.toLowerCase()) ||
        franquia.cidade.toLowerCase().includes(search.toLowerCase())
      ),
    [search, franquias]
  );

  const totals = useMemo(() => {
    const ativos = franquias.filter((item) => item.status === "Ativa").length;
    const pendentes = franquias.filter((item) => item.status === "Pendente").length;
    const suspensas = franquias.filter((item) => item.status === "Suspensa").length;
    const receita = franquias.reduce((sum, item) => sum + item.receita, 0);
    const royalties = franquias.reduce((sum, item) => sum + item.royalties, 0);
    return { total: franquias.length, ativos, pendentes, suspensas, receita, royalties };
  }, [franquias]);

  return (
    <div className="px-6 pb-6 pt-2 text-white space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-neutral-400">Módulo Franquias</p>
          <h1 className="text-2xl font-bold tracking-tight">Gestão de Franquias</h1>
          <p className="mt-1 text-sm text-neutral-400 max-w-2xl">
            Controle centralizado de operações, contratos, integrações e ativação de novas franquias em ambiente multi-tenant.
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

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {[
          { label: "Total de Franquias", value: totals.total, color: "text-blue-400" },
          { label: "Franquias Ativas", value: totals.ativos, color: "text-emerald-400" },
          { label: "Franquias Pendentes", value: totals.pendentes, color: "text-yellow-400" },
          { label: "Franquias Suspensas", value: totals.suspensas, color: "text-red-400" },
          { label: "Receita da Rede", value: formatCurrency(totals.receita), color: "text-green-400" },
          { label: "Royalties Recebidos", value: formatCurrency(totals.royalties), color: "text-amber-400" },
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
              <CardDescription className="text-xs">Veja o panorama de unidades, modelos comerciais, status e progresso de ativação.</CardDescription>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setSearch("")}>Limpar filtro</Button>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto p-4 pt-0">
          <Table className="min-w-full">
            <TableHeader>
              <TableRow>
                <TableHead className="whitespace-nowrap">Logo</TableHead>
                <TableHead className="whitespace-nowrap">Nome</TableHead>
                <TableHead className="whitespace-nowrap">Tipo de Unidade</TableHead>
                <TableHead className="whitespace-nowrap">Cidade</TableHead>
                <TableHead className="whitespace-nowrap">Estado</TableHead>
                <TableHead className="whitespace-nowrap">Modelo de Operação</TableHead>
                <TableHead className="whitespace-nowrap">Status</TableHead>
                <TableHead className="whitespace-nowrap">Data de Cadastro</TableHead>
                <TableHead className="whitespace-nowrap">Data de Ativação</TableHead>
                <TableHead className="text-right whitespace-nowrap">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredFranquias.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-8 text-neutral-400">
                    Nenhuma franquia encontrada. Ajuste o filtro ou crie uma nova franquia.
                  </TableCell>
                </TableRow>
              ) : (
                filteredFranquias.map((franquia) => (
                  <TableRow key={franquia.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <img src={franquia.logo} alt={franquia.nome} className="h-8 w-8 rounded-full object-cover border border-neutral-700" />
                      </div>
                    </TableCell>
                    <TableCell className="font-semibold text-white">{franquia.nome}</TableCell>
                    <TableCell>{franquia.tipo}</TableCell>
                    <TableCell>{franquia.cidade}</TableCell>
                    <TableCell>{franquia.estado}</TableCell>
                    <TableCell>{franquia.modeloOperacao}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant(franquia.status) as any}>{franquia.status}</Badge>
                    </TableCell>
                    <TableCell>{franquia.cadastro}</TableCell>
                    <TableCell>{franquia.ativacao}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="sm" variant="outline">Ações</Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent>
                          <DropdownMenuItem onClick={() => navigate(`/franquias/${franquia.id}`)}>
                            <Eye size={16} /> Visualizar
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => navigate(`/franquias/novo`)}>
                            <Copy size={16} /> Clonar Franquia
                          </DropdownMenuItem>
                          <DropdownMenuItem>
                            <ShieldCheck size={16} /> Acessar como Franquia
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem>
                            <RefreshCw size={16} /> Reativar
                          </DropdownMenuItem>
                          <DropdownMenuItem>
                            <Lock size={16} /> Suspender
                          </DropdownMenuItem>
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
        </CardContent>
      </Card>

      <Dialog open={!!franquiaParaExcluir} onOpenChange={(open) => { if (!open) setFranquiaParaExcluir(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir franquia</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir <span className="font-semibold text-white">{franquiaParaExcluir?.nome}</span>? Essa ação não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setFranquiaParaExcluir(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={confirmarExclusao}>
              <Trash2 size={16} /> Excluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ListagemFranquias;
