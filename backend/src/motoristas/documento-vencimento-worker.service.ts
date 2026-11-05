import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { executarComoRede } from '../common/rls/rls-context';
import { DriverDocumentsService } from './driver-documents.service';

// RN-071 — vencimento de documentos do motorista. Mesmo padrão do
// SaqueConciliacaoWorkerService: setInterval sem sobreposição, em contexto de
// rede (RLS). Roda de hora em hora; como o marco avisado fica gravado no
// documento (UPDATE condicional), cada aviso sai uma vez só, mesmo com N
// réplicas. DOCUMENTO_VENCIMENTO_DESLIGADO=true desliga.
const TICK_MS = 60 * 60_000;

@Injectable()
export class DocumentoVencimentoWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('DocumentoVencimentoWorker');
  private timer?: NodeJS.Timeout;
  private rodando = false;

  constructor(private readonly documentos: DriverDocumentsService) {}

  onModuleInit(): void {
    if (process.env.DOCUMENTO_VENCIMENTO_DESLIGADO === 'true' || process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void executarComoRede('worker:documento-vencimento', () => this.processar()), TICK_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async processar(): Promise<void> {
    if (this.rodando) return;
    this.rodando = true;
    try {
      const { avisados, suspensos } = await this.documentos.processarVencimentos();
      if (avisados > 0) this.logger.log(`Vencimento de documentos: ${avisados} aviso(s), ${suspensos} motorista(s) fora de operação`);
    } catch (e: any) {
      this.logger.error(`falha no job de vencimento de documentos: ${e?.message}`, e?.stack);
    } finally {
      this.rodando = false;
    }
  }
}
