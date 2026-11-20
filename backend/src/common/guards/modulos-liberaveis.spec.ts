import { GUARDS_METADATA } from '@nestjs/common/constants';
import { REQUIRE_MODULE_KEY } from '../decorators/require-module.decorator';
import { ModuleAccessGuard } from './module-access.guard';
import { DashboardController } from '../../dashboard/dashboard.controller';
import { OperationalDashboardController } from '../../operational-dashboard/operational-dashboard.controller';
import { OperationalRulesController } from '../../operational-rules/operational-rules.controller';
import { LiquidacaoController } from '../../liquidacao/liquidacao.controller';
import { WithdrawalsController } from '../../withdrawals/withdrawals.controller';
import { WalletsController } from '../../wallets/wallets.controller';

// Dashboard Corporativo e Gestão Operacional deixaram de ser "sempre liberados"
// e viraram módulos do wizard de franquia: o backend precisa travá-los de
// verdade (antes só a Sidebar escondia — e nem isso, eram sempre visíveis).
describe('Módulos liberáveis no wizard — trava no backend', () => {
  const casos: [string, any, string[]][] = [
    ['Dashboard Corporativo', DashboardController, ['dashboard-corporativo']],
    ['Gestão Operacional › Dashboard', OperationalDashboardController, ['gestao-operacional']],
    ['Gestão Operacional › Regras', OperationalRulesController, ['gestao-operacional']],
    ['Gestão Operacional › Liquidação', LiquidacaoController, ['gestao-operacional']],
    ['Gestão Operacional › Saques', WithdrawalsController, ['gestao-operacional']],
    // carteiras também servem o módulo Financeiro (extrato, fluxo de caixa…)
    ['Carteiras', WalletsController, ['financeiro', 'gestao-operacional']],
  ];

  it.each(casos)('%s exige o módulo e roda o ModuleAccessGuard', (_nome, controller, modulos) => {
    expect(Reflect.getMetadata(REQUIRE_MODULE_KEY, controller)).toEqual(modulos);
    expect(Reflect.getMetadata(GUARDS_METADATA, controller)).toContain(ModuleAccessGuard);
  });
});
