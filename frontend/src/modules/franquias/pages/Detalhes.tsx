import React, { useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle } from "lucide-react";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../components/ui/tabs";
import { getFranquiaById } from "../data";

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

const DetalhesFranquia: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const franquia = useMemo(() => (id ? getFranquiaById(id) : undefined), [id]);

  if (!franquia) {
    return (
      <div className="px-6 pb-6 pt-2 text-white">
        <Button variant="secondary" size="sm" onClick={() => navigate("/franquias")}>Voltar</Button>
        <div className="mt-4 rounded-2xl border border-red-700 bg-red-950/30 p-6">
          <h1 className="text-2xl font-bold">Franquia não encontrada</h1>
          <p className="mt-3 text-neutral-400">Verifique o link ou retorne para a lista de franquias.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-6 pb-6 pt-2 text-white space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Button variant="secondary" size="sm" onClick={() => navigate("/franquias")}> 
            <ArrowLeft size={16} /> Voltar
          </Button>
        </div>
        <div className="space-y-2">
          <p className="text-sm uppercase tracking-[0.24em] text-neutral-400">Detalhes da Franquia</p>
          <h1 className="text-2xl font-bold">{franquia.nome}</h1>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" size="sm">Suspender</Button>
          <Button variant="default" size="sm">Reativar</Button>
          <Button variant="secondary" size="sm">Acessar como Franquia</Button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card className="border-neutral-800">
          <CardHeader>
            <CardTitle>Visão Geral</CardTitle>
            <CardDescription>Informações essenciais do contrato, modelo de operação e identidade da rede.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <p className="text-sm text-neutral-400">Status</p>
              <Badge variant={statusVariant(franquia.status) as any}>{franquia.status}</Badge>
            </div>
            <div className="space-y-2">
              <p className="text-sm text-neutral-400">Tipo</p>
              <p>{franquia.tipo}</p>
            </div>
            <div className="space-y-2">
              <p className="text-sm text-neutral-400">Cidade</p>
              <p>{franquia.cidade} / {franquia.estado}</p>
            </div>
            <div className="space-y-2">
              <p className="text-sm text-neutral-400">Ativado em</p>
              <p>{franquia.ativacao}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-neutral-800 bg-neutral-950/50">
          <CardHeader>
            <CardTitle>Administração</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <p className="text-xs uppercase tracking-[0.24em] text-neutral-400">Responsável</p>
              <p className="font-semibold">{franquia.responsavel.nome}</p>
              <p className="text-sm text-neutral-400">{franquia.responsavel.email}</p>
              <p className="text-sm text-neutral-400">{franquia.responsavel.telefone}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs uppercase tracking-[0.24em] text-neutral-400">Administrador</p>
              <p className="font-semibold">{franquia.administrador.nome}</p>
              <p className="text-sm text-neutral-400">{franquia.administrador.email}</p>
              <p className="text-sm text-neutral-400">Login: {franquia.administrador.login}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="geral">
        <TabsList>
          <TabsTrigger value="geral">Geral</TabsTrigger>
          <TabsTrigger value="contrato">Contrato</TabsTrigger>
          <TabsTrigger value="operacao">Operação</TabsTrigger>
          <TabsTrigger value="modulos">Módulos</TabsTrigger>
          <TabsTrigger value="integracoes">Integrações</TabsTrigger>
          <TabsTrigger value="whitelabel">White Label</TabsTrigger>
          <TabsTrigger value="usuarios">Usuários</TabsTrigger>
          <TabsTrigger value="auditoria">Auditoria</TabsTrigger>
        </TabsList>

        <TabsContent value="geral">
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="border-neutral-800">
              <CardHeader>
                <CardTitle>Dados Empresariais</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-neutral-400">Razão Social: {franquia.nome}</p>
                <p className="text-sm text-neutral-400">Cidade: {franquia.cidade}</p>
                <p className="text-sm text-neutral-400">Endereço: {franquia.endereco.rua}, {franquia.endereco.numero} - {franquia.endereco.bairro}</p>
              </CardContent>
            </Card>
            <Card className="border-neutral-800">
              <CardHeader>
                <CardTitle>Responsável</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-neutral-400">{franquia.responsavel.nome}</p>
                <p className="text-sm text-neutral-400">CPF: {franquia.responsavel.cpf}</p>
                <p className="text-sm text-neutral-400">E-mail: {franquia.responsavel.email}</p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="contrato">
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="border-neutral-800">
              <CardHeader>
                <CardTitle>Valores</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-neutral-400">Setup: R$ {franquia.contrato.setup}</p>
                <p className="text-sm text-neutral-400">Mensalidade: R$ {franquia.contrato.mensalidade}</p>
                <p className="text-sm text-neutral-400">Royalties: {franquia.contrato.royaltiesPercentual}%</p>
              </CardContent>
            </Card>
            <Card className="border-neutral-800">
              <CardHeader>
                <CardTitle>Vigência</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-neutral-400">Prazo contratual: {franquia.contrato.prazoContratual}</p>
                <p className="text-sm text-neutral-400">Início: {franquia.contrato.inicio}</p>
                <p className="text-sm text-neutral-400">Renovação: {franquia.contrato.renovacao}</p>
                <p className="text-sm text-neutral-400">Renovação automática: {franquia.contrato.renovacaoAutomatica ? "Sim" : "Não"}</p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="operacao">
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="border-neutral-800">
              <CardHeader>
                <CardTitle>Modelo de cobrança</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-neutral-400">{franquia.modeloOperacao}</p>
              </CardContent>
            </Card>
            <Card className="border-neutral-800">
              <CardHeader>
                <CardTitle>Indicadores</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-neutral-400">Receita: R$ {franquia.receita.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p>
                <p className="text-sm text-neutral-400">Royalties: R$ {franquia.royalties.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="modulos">
          <div className="grid gap-4 sm:grid-cols-3">
            {Object.entries(franquia.modulos).map(([module, active]) => (
              <Card key={module} className="border-neutral-800">
                <CardHeader>
                  <CardTitle className="capitalize">{module.replace(/([A-Z])/g, " $1")}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-neutral-400">Status: {active ? "Ativo" : "Inativo"}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="integracoes">
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="border-neutral-800">
              <CardHeader>
                <CardTitle>Mapas</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-neutral-400">Google Maps: {franquia.integracoes.googleMaps ? "Conectado" : "Não"}</p>
                <p className="text-sm text-neutral-400">Google Places: {franquia.integracoes.googlePlaces ? "Conectado" : "Não"}</p>
                <p className="text-sm text-neutral-400">Google Routes: {franquia.integracoes.googleRoutes ? "Conectado" : "Não"}</p>
              </CardContent>
            </Card>
            <Card className="border-neutral-800">
              <CardHeader>
                <CardTitle>Pagamentos</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-neutral-400">Gateway: {franquia.integracoes.gateway}</p>
                <p className="text-sm text-neutral-400">Status: {franquia.integracoes.gatewayKey ? "Configurado" : "Pendente"}</p>
              </CardContent>
            </Card>
            <Card className="border-neutral-800">
              <CardHeader>
                <CardTitle>Comunicação</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-neutral-400">WhatsApp: {franquia.integracoes.whatsapp ? "Ativo" : "Inativo"}</p>
                <p className="text-sm text-neutral-400">SMS: {franquia.integracoes.sms ? "Ativo" : "Inativo"}</p>
                <p className="text-sm text-neutral-400">E-mail: {franquia.integracoes.email ? "Ativo" : "Inativo"}</p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="whitelabel">
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="border-neutral-800">
              <CardHeader>
                <CardTitle>Branding</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-neutral-400">Aplicativo: {franquia.whiteLabel.appName}</p>
                <p className="text-sm text-neutral-400">Cor primária: {franquia.whiteLabel.primaryColor}</p>
                <p className="text-sm text-neutral-400">Cor secundária: {franquia.whiteLabel.secondaryColor}</p>
              </CardContent>
            </Card>
            <Card className="border-neutral-800">
              <CardHeader>
                <CardTitle>Assets</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <img src={franquia.whiteLabel.logoUrl} alt="Logo" className="h-20 w-full rounded-xl object-cover" />
                <img src={franquia.whiteLabel.iconUrl} alt="Ícone" className="h-20 w-full rounded-xl object-cover" />
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="usuarios">
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="border-neutral-800">
              <CardHeader>
                <CardTitle>Administradores</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-neutral-400">Nome: {franquia.administrador.nome}</p>
                <p className="text-sm text-neutral-400">Login: {franquia.administrador.login}</p>
                <p className="text-sm text-neutral-400">E-mail: {franquia.administrador.email}</p>
              </CardContent>
            </Card>
            <Card className="border-neutral-800">
              <CardHeader>
                <CardTitle>Permissões</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-neutral-400">Perfis: Franquia Admin, Operações, Financeiro</p>
                <p className="text-sm text-neutral-400">Acesso: Portal da franquia e Painel Master</p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="auditoria">
          <Card className="border-neutral-800">
            <CardHeader>
              <CardTitle>Histórico de Auditoria</CardTitle>
              <CardDescription>Últimas alterações registradas no sistema.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { user: "Ana TechDriver", date: "17/07/2026 10:24", change: "Atualizou configuração de módulos e ativou integração Google Maps." },
                { user: "Lucas Master", date: "15/07/2026 18:02", change: "Suspendeu a franquia temporariamente por não conformidade de contrato." },
                { user: "Mariana Silva", date: "01/07/2026 14:12", change: "Atualizou dados do responsável e contrato comercial." },
              ].map((item, index) => (
                <div key={index} className="rounded-2xl border border-neutral-800 bg-neutral-950 p-4">
                  <p className="text-sm text-neutral-400">{item.date}</p>
                  <p className="font-semibold">{item.user}</p>
                  <p className="text-sm text-neutral-400">{item.change}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default DetalhesFranquia;
