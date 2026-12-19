import { Motorista, MotoristaOrigem } from './entities/motorista.entity';

// Motorista cadastrado pelo PAINEL que ainda não completou o cadastro no app.
// Todo autocadastro grava contractAcceptedAt (aceite do contrato na Etapa 08);
// o cadastro manual do painel nunca grava — é ele que o "Completar cadastro"
// do app preenche (DriverRegistrationService.completarCadastroPainel).
export function cadastroPainelIncompleto(m: Pick<Motorista, 'origem' | 'contractAcceptedAt'>): boolean {
  return m.origem === MotoristaOrigem.PAINEL && !m.contractAcceptedAt;
}
