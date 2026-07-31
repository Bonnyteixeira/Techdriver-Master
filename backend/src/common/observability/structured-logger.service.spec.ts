import { StructuredLogger } from './structured-logger.service';

// P9 (hardening): "logs estruturados" — cada linha de log agora é um JSON
// válido, indexável por qualquer coletor (ELK/CloudWatch/Loki), em vez do
// texto colorido padrão só legível por humano no terminal.
describe('StructuredLogger (P9 — observabilidade)', () => {
  it('emite cada linha de log como um objeto JSON válido com timestamp/level/context/message', () => {
    const logger = new StructuredLogger({ logLevels: ['error', 'warn', 'log'] });
    const spy = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);

    logger.log('mensagem de teste', 'MeuContexto');

    expect(spy).toHaveBeenCalled();
    const linhaEscrita = spy.mock.calls[0][0] as string;
    const parsed = JSON.parse(linhaEscrita.trim());
    expect(parsed).toEqual(expect.objectContaining({ level: 'log', context: 'MeuContexto', message: 'mensagem de teste' }));
    expect(() => new Date(parsed.timestamp).toISOString()).not.toThrow();

    spy.mockRestore();
  });

  // P7 (hardening — certificação nacional): JSON.stringify(new Error(...))
  // retorna "{}" (message/stack não são enumeráveis) — achado real durante
  // esta auditoria, uma exceção logada virava um log estruturado sem stack
  // trace nenhum, inutilizável pra diagnosticar uma falha crítica em produção.
  it('serializa um Error com name/message/stack em vez de "{}"', () => {
    const logger = new StructuredLogger({ logLevels: ['error'] });
    // ConsoleLogger escreve nível 'error' em stderr, não stdout.
    const spy = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);

    logger.error(new Error('falha crítica de bootstrap'), 'ExceptionHandler');

    const linhaEscrita = spy.mock.calls[0][0] as string;
    const parsed = JSON.parse(linhaEscrita.trim());
    expect(parsed.message).not.toEqual({});
    expect(parsed.message.name).toBe('Error');
    expect(parsed.message.message).toBe('falha crítica de bootstrap');
    expect(typeof parsed.message.stack).toBe('string');

    spy.mockRestore();
  });
});
