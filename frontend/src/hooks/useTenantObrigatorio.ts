import { useCallback } from 'react';
import { useRedeVisao } from '../contexts/RedeVisaoContext';
import { useToast } from '../components/ui/toast';
import { MSG_FRANQUIA_OBRIGATORIA } from '../components/AvisoFranquiaObrigatoria';

/**
 * Regra oficial Matriz × Franqueado: quando o Painel Master vai CRIAR um
 * registro que pertence a uma unidade (categoria, tarifa, cupom, serviço,
 * motorista, veículo, ...), ele precisa ter uma franquia selecionada na barra
 * Visualização da Rede. Este hook centraliza a checagem + a mensagem de tela.
 *
 *   const { precisaFranquia, exigirFranquia } = useTenantObrigatorio();
 *   ...
 *   <button onClick={() => { if (!exigirFranquia()) return; navigate('/x/novo'); }} />
 *   {precisaFranquia && <AvisoFranquiaObrigatoria />}
 */
export function useTenantObrigatorio() {
  const rede = useRedeVisao();
  const { toast } = useToast();

  // Só a Matriz sem franquia escolhida ("Toda a Rede"). Franqueado tem o
  // tenantId travado no JWT — nunca cai aqui.
  const precisaFranquia = rede.isMaster && !rede.tenantId;

  /**
   * Retorna `true` se pode prosseguir; `false` (e mostra toast + rola ao topo)
   * quando a Matriz precisa escolher a franquia primeiro.
   */
  const exigirFranquia = useCallback(
    (descricao: string = MSG_FRANQUIA_OBRIGATORIA): boolean => {
      if (!precisaFranquia) return true;
      toast({ variant: 'warning', title: 'Selecione uma franquia', description: descricao });
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
      return false;
    },
    [precisaFranquia, toast],
  );

  return {
    precisaFranquia,
    exigirFranquia,
    tenantId: rede.tenantId,
    isMaster: rede.isMaster,
    franquiaSelecionadaNome: rede.franquiaSelecionadaNome,
  };
}

export default useTenantObrigatorio;
