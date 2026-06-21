import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { CORES } from '../../constants/cores';
import { TAMANHOS } from '../../constants/tamanhos';
import { useAuth } from '../../hooks/useAuth';

interface ItemMenu {
  icone: keyof typeof Ionicons.glyphMap;
  rotulo: string;
  rota?: string;
  acao?: () => void;
  cor?: string;
  separadorApos?: boolean;
}

interface MenuLateralProps {
  onFechar: () => void;
}

export function MenuLateral({ onFechar }: MenuLateralProps) {
  const { usuario, logout } = useAuth();

  const navegar = (rota: string) => {
    onFechar();
    router.push(rota as never);
  };

  const confirmarLogout = () => {
    Alert.alert('Sair', 'Deseja realmente sair da sua conta?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sair',
        style: 'destructive',
        onPress: async () => {
          onFechar();
          await logout();
          router.replace('/(auth)/boas-vindas');
        },
      },
    ]);
  };

  const itens: ItemMenu[] = [
    { icone: 'notifications-outline', rotulo: 'Notificações',         rota: '/notificacoes' },
    { icone: 'time-outline',          rotulo: 'Histórico',             rota: '/(tabs)/historico', separadorApos: true },
    { icone: 'wallet-outline',        rotulo: 'Carteira',              rota: '/(tabs)/carteira' },
    { icone: 'card-outline',          rotulo: 'Formas de Pagamento',   rota: '/pagamento/metodos' },
    { icone: 'people-outline',        rotulo: 'Indicação',             rota: '/indicacao', separadorApos: true },
    { icone: 'heart-outline',         rotulo: 'Favoritos',             rota: '/favoritos' },
    { icone: 'help-circle-outline',   rotulo: 'FAQ',                   rota: '/faq' },
    { icone: 'alert-circle-outline',  rotulo: 'SOS',                   rota: '/sos', cor: CORES.ERRO, separadorApos: true },
    { icone: 'language-outline',      rotulo: 'Alterar idioma',        rota: '/idioma' },
    { icone: 'chatbubble-outline',    rotulo: 'Fazer uma reclamação',  rota: '/reclamacao', separadorApos: true },
    { icone: 'information-circle-outline', rotulo: 'Sobre',            rota: '/sobre' },
    { icone: 'trash-outline',         rotulo: 'Excluir conta',         cor: CORES.ERRO,
      acao: () => Alert.alert('Excluir conta', 'Esta ação é irreversível. Deseja continuar?', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Excluir', style: 'destructive', onPress: () => {} },
      ]),
    },
    { icone: 'power-outline', rotulo: 'Sair', cor: CORES.LARANJA, acao: confirmarLogout },
  ];

  return (
    <View style={estilos.container}>
      {/* Cabeçalho do usuário */}
      <View style={estilos.cabecalho}>
        <View style={estilos.fotoCont}>
          {usuario?.foto ? (
            <Image source={{ uri: usuario.foto }} style={estilos.foto} />
          ) : (
            <View style={estilos.fotoPlaceholder}>
              <Text style={estilos.fotoIniciais}>
                {usuario?.nome.charAt(0).toUpperCase() ?? 'U'}
              </Text>
            </View>
          )}
        </View>
        <View style={estilos.infoUsuario}>
          <Text style={estilos.nomeUsuario} numberOfLines={1}>
            {usuario?.nome ?? 'Usuário'}
          </Text>
          <Text style={estilos.emailUsuario} numberOfLines={1}>
            {usuario?.email ?? ''}
          </Text>
          <TouchableOpacity
            onPress={() => navegar('/(tabs)/perfil')}
            style={estilos.btnEditarPerfil}
          >
            <Text style={estilos.txtEditarPerfil}>Editar perfil</Text>
            <Ionicons name="pencil" size={12} color={CORES.LARANJA} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Itens do menu */}
      <ScrollView style={estilos.lista} showsVerticalScrollIndicator={false}>
        {itens.map((item) => (
          <View key={item.rotulo}>
            <TouchableOpacity
              style={estilos.item}
              onPress={() => item.acao ? item.acao() : item.rota && navegar(item.rota)}
              activeOpacity={0.7}
            >
              <Ionicons
                name={item.icone}
                size={TAMANHOS.ICONE_SM + 2}
                color={item.cor ?? CORES.LARANJA}
              />
              <Text style={[estilos.itemTexto, item.cor ? { color: item.cor } : null]}>
                {item.rotulo}
              </Text>
            </TouchableOpacity>
            {item.separadorApos && <View style={estilos.separador} />}
          </View>
        ))}
        <View style={{ height: TAMANHOS.XXL }} />
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: CORES.BRANCO,
  },
  cabecalho: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TAMANHOS.MD,
    padding: TAMANHOS.LG,
    paddingTop: TAMANHOS.XXL,
    backgroundColor: '#FFF8F5',
    borderBottomWidth: 1,
    borderBottomColor: CORES.BORDA,
  },
  fotoCont: {
    width: 64,
    height: 64,
    borderRadius: 32,
    overflow: 'hidden',
  },
  foto: {
    width: '100%',
    height: '100%',
  },
  fotoPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: CORES.PRIMARIO,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fotoIniciais: {
    fontSize: TAMANHOS.FONTE_XL,
    fontWeight: '700',
    color: CORES.BRANCO,
  },
  infoUsuario: {
    flex: 1,
    gap: 2,
  },
  nomeUsuario: {
    fontSize: TAMANHOS.FONTE_MD,
    fontWeight: '700',
    color: CORES.TEXTO,
  },
  emailUsuario: {
    fontSize: TAMANHOS.FONTE_XS,
    color: CORES.TEXTO_SUAVE,
  },
  btnEditarPerfil: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  txtEditarPerfil: {
    fontSize: TAMANHOS.FONTE_XS,
    color: CORES.LARANJA,
    fontWeight: '600',
  },
  lista: {
    flex: 1,
    paddingTop: TAMANHOS.SM,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TAMANHOS.MD,
    paddingHorizontal: TAMANHOS.LG,
    paddingVertical: TAMANHOS.MD,
  },
  itemTexto: {
    fontSize: TAMANHOS.FONTE_BASE,
    color: CORES.TEXTO,
    fontWeight: '500',
  },
  separador: {
    height: 1,
    backgroundColor: CORES.BORDA,
    marginHorizontal: TAMANHOS.LG,
    marginVertical: TAMANHOS.XS,
  },
});
