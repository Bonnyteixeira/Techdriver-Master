import React from 'react';
import { useAuth } from '../../../core/auth/AuthContext';
import { PassageiroHomeScreen } from './PassageiroHomeScreen';
import { MotoristaHomeScreen } from './MotoristaHomeScreen';

export function HomeScreen() {
  const { usuario } = useAuth();
  return usuario?.perfilAtivo === 'motorista' ? <MotoristaHomeScreen /> : <PassageiroHomeScreen />;
}
