import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
// Sem @types/react-test-renderer no projeto: só o necessário, tipado aqui.
interface No { props: any; findAllByType(t: unknown): No[] }
interface Renderizado { root: No }
const renderer: { create(el: React.ReactElement): Renderizado } = require('react-test-renderer');
const { act }: { act(fn: () => Promise<void>): Promise<void> } = require('react-test-renderer');
import CancelarCorridaModal from './CancelarCorridaModal';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@shared/hooks/useHideStatusBarOnVisible', () => ({ useHideStatusBarOnVisible: () => undefined }));

const texto = (t: No) => ([] as unknown[]).concat(t.props.children).join('');
const textos = (r: Renderizado) => r.root.findAllByType(Text).map(texto);
const toque = (r: Renderizado, rotulo: string) => {
  const alvo = r.root.findAllByType(TouchableOpacity).find((b) => b.findAllByType(Text).some((t) => texto(t) === rotulo));
  if (!alvo) throw new Error(`botão "${rotulo}" não encontrado`);
  return act(async () => { await alvo.props.onPress(); });
};

jest.setTimeout(30000);

describe('TELA-23 / TELA-24 — folha de cancelamento', () => {
  it('passageiro vê a taxa do servidor e cancela com o motivo escolhido', async () => {
    const confirmar = jest.fn().mockResolvedValue(undefined);
    const consultarTaxa = jest.fn().mockResolvedValue({ cobravel: true, valor: 6, gratisAte: null, motivo: 'Fora do tempo de cancelamento gratuito' });
    let r!: Renderizado;
    await act(async () => {
      r = renderer.create(<CancelarCorridaModal visible papel="PASSAGEIRO" onClose={jest.fn()} confirmar={confirmar} consultarTaxa={consultarTaxa} />);
    });
    expect(textos(r)).toContain('Será cobrada a taxa de cancelamento de R$ 6,00 (fora do tempo de cancelamento gratuito).');
    // sem motivo o botão de confirmar não aparece
    expect(textos(r)).not.toContain('Cancelar corrida');
    await toque(r, 'Mudei de planos');
    await toque(r, 'Cancelar corrida');
    expect(confirmar).toHaveBeenCalledWith('Mudei de planos');
  });

  it('falha do servidor fica visível na folha (antes: ia para a Home com a corrida viva)', async () => {
    const confirmar = jest.fn().mockRejectedValue({ response: { status: 500 } });
    let r!: Renderizado;
    await act(async () => {
      r = renderer.create(<CancelarCorridaModal visible papel="MOTORISTA" onClose={jest.fn()} confirmar={confirmar} />);
    });
    await toque(r, 'Problema com o veículo');
    await toque(r, 'Cancelar corrida');
    expect(textos(r).some((t: string) => /NÃO foi cancelada/.test(t))).toBe(true);
    expect(textos(r).some((t: string) => /volta para a busca/.test(t))).toBe(true);
  });
});
