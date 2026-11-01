import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';

// TELA-06 / COMP-F0-03 — PERMISSIONS_PRIMER: explica ANTES de pedir
// localização e notificações (antes o diálogo do sistema aparecia sem
// contexto ao abrir a Home). Mostrado uma vez por aparelho e perfil; se o
// usuário já concedeu as duas no sistema, nem aparece.
const CHAVE = (perfil: 'driver' | 'passenger') => `@techdriver:permissions-primer-v1:${perfil}`;

export async function primerJaVisto(perfil: 'driver' | 'passenger'): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(CHAVE(perfil))) === '1';
  } catch {
    return true; // armazenamento indisponível: não prende o usuário na tela
  }
}

export async function marcarPrimerVisto(perfil: 'driver' | 'passenger'): Promise<void> {
  await AsyncStorage.setItem(CHAVE(perfil), '1').catch(() => {});
}

export async function permissoesJaConcedidas(): Promise<boolean> {
  try {
    const [loc, notif] = await Promise.all([Location.getForegroundPermissionsAsync(), Notifications.getPermissionsAsync()]);
    return loc.status === 'granted' && notif.status === 'granted';
  } catch {
    return false;
  }
}

export async function precisaMostrarPrimer(perfil: 'driver' | 'passenger'): Promise<boolean> {
  if (await primerJaVisto(perfil)) return false;
  return !(await permissoesJaConcedidas());
}

// Pede as duas permissões em sequência, depois da explicação.
export async function solicitarPermissoes(): Promise<{ localizacao: boolean; notificacoes: boolean }> {
  let localizacao = false;
  let notificacoes = false;
  try { localizacao = (await Location.requestForegroundPermissionsAsync()).status === 'granted'; } catch { /* segue */ }
  try { notificacoes = (await Notifications.requestPermissionsAsync()).status === 'granted'; } catch { /* segue */ }
  return { localizacao, notificacoes };
}
