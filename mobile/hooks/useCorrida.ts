import { useContext } from 'react';
import { CorridaContext } from '../contexts/CorridaContext';

export function useCorrida() {
  const context = useContext(CorridaContext);
  if (!context) {
    throw new Error('useCorrida deve ser usado dentro do CorridaProvider');
  }
  return context;
}
