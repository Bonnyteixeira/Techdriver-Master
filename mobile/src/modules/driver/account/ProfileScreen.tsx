import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import { ScreenBackground } from '@shared/components';
import { Routes } from '@navigation/routes';

const PROFILE = {
  name: 'Carlos Silva',
  email: 'carlos.silva@email.com',
  phone: '(12) 98888-8888',
  cpf: '•••.•••.•••-••',
  birthDate: '22/07/1985',
  memberSince: 'Mar 2023',
  rating: 4.8,
  trips: 1247,
  earnings: 'R$ 18.420',
  initial: 'C',
  car: 'Honda Civic',
  plate: 'SJC-4E21',
  carColor: 'Prata',
  docsStatus: 'Aprovado',
};

function InfoRow({ color, label, value, last }: { color: string; label: string; value: string; last?: boolean }) {
  const s = useThemedStyles(createStyles);
  return (
    <View style={[s.infoRow, !last && s.infoRowBorder]}>
      <View style={[s.infoDot, { backgroundColor: color }]} />
      <View style={{ flex: 1 }}>
        <Text style={s.infoLabel}>{label}</Text>
        <Text style={s.infoValue}>{value}</Text>
      </View>
    </View>
  );
}

function MenuItem({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  const s = useThemedStyles(createStyles);
  return (
    <TouchableOpacity style={s.menuItem} onPress={onPress} activeOpacity={0.7}>
      <Text style={[s.menuLabel, danger && s.menuDanger]}>{label}</Text>
      <Text style={[s.menuChevron, danger && s.menuDanger]}>›</Text>
    </TouchableOpacity>
  );
}

export default function ProfileScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = createStyles(colors);

  return (
    <ScreenBackground>
    <SafeAreaView style={s.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>

        {/* ── Header ── */}
        <View style={s.header}>
          <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
            <Text style={s.backText}>‹</Text>
          </TouchableOpacity>

          <View style={s.avatarWrap}>
            <View style={s.avatar}>
              <Text style={s.avatarText}>{PROFILE.initial}</Text>
            </View>
            <TouchableOpacity
              style={s.cameraBtn}
              onPress={() => navigation.navigate(Routes.DRIVER_EDIT_PROFILE)}
            >
              <View style={s.cameraLens}>
                <View style={s.cameraLensInner} />
              </View>
            </TouchableOpacity>
          </View>

          <Text style={s.name}>{PROFILE.name}</Text>
          <View style={s.roleBadge}>
            <Text style={s.roleBadgeText}>MOTORISTA</Text>
          </View>

          <View style={s.statsRow}>
            <View style={s.statItem}>
              <Text style={s.statValue}>{PROFILE.trips.toLocaleString('pt-BR')}</Text>
              <Text style={s.statLabel}>Corridas</Text>
            </View>
            <View style={s.statSep} />
            <View style={s.statItem}>
              <Text style={s.statValue}>★ {PROFILE.rating}</Text>
              <Text style={s.statLabel}>Avaliação</Text>
            </View>
            <View style={s.statSep} />
            <View style={s.statItem}>
              <Text style={s.statValue}>{PROFILE.earnings}</Text>
              <Text style={s.statLabel}>Total ganhos</Text>
            </View>
          </View>
        </View>

        {/* ── Informações pessoais ── */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Informações pessoais</Text>
          <View style={s.card}>
            <InfoRow color={colors.turquoise} label="E-mail" value={PROFILE.email} />
            <InfoRow color={colors.avatarPurple} label="Telefone" value={PROFILE.phone} />
            <InfoRow color={colors.pinOrigin} label="CPF" value={PROFILE.cpf} />
            <InfoRow color={colors.warning} label="Data de nascimento" value={PROFILE.birthDate} last />
          </View>
          <TouchableOpacity
            style={s.editBtn}
            onPress={() => navigation.navigate(Routes.DRIVER_EDIT_PROFILE)}
            activeOpacity={0.85}
          >
            <Text style={s.editBtnText}>Editar perfil</Text>
          </TouchableOpacity>
        </View>

        {/* ── Veículo ── */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Veículo</Text>
          <View style={s.card}>
            <InfoRow color={colors.turquoise} label="Modelo" value={`${PROFILE.car} · ${PROFILE.carColor}`} />
            <InfoRow color={colors.pinOrigin} label="Placa" value={PROFILE.plate} />
            <InfoRow color={colors.success} label="Documentos" value={PROFILE.docsStatus} last />
          </View>
          <TouchableOpacity
            style={s.editBtn}
            onPress={() => navigation.navigate(Routes.DRIVER_VEHICLE)}
            activeOpacity={0.85}
          >
            <Text style={s.editBtnText}>Gerenciar veículo</Text>
          </TouchableOpacity>
        </View>

        {/* ── Minha conta ── */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Minha conta</Text>
          <View style={s.card}>
            <MenuItem label="Histórico de corridas" onPress={() => navigation.navigate(Routes.DRIVER_HISTORY)} />
            <MenuItem label="Ganhos" onPress={() => navigation.navigate(Routes.DRIVER_EARNINGS)} />
            <MenuItem label="Carteira" onPress={() => navigation.navigate(Routes.DRIVER_WALLET)} />
            <MenuItem label="Formas de pagamento" onPress={() => navigation.navigate(Routes.DRIVER_PAYMENTS)} />
            <MenuItem label="Informações bancárias" onPress={() => navigation.navigate(Routes.DRIVER_BANKING)} />
            <MenuItem label="Gerenciar documentos" onPress={() => navigation.navigate(Routes.DRIVER_DOCUMENTS)} />
            <MenuItem label="Solicitar saque" onPress={() => navigation.navigate(Routes.DRIVER_WITHDRAW)} />
          </View>
        </View>

        {/* ── Suporte ── */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Suporte</Text>
          <View style={s.card}>
            <MenuItem label="FAQ" onPress={() => navigation.navigate(Routes.DRIVER_FAQ)} />
            <MenuItem label="Chat com suporte" onPress={() => navigation.navigate(Routes.DRIVER_FAQ)} />
            <MenuItem label="Tickets" onPress={() => navigation.navigate(Routes.DRIVER_COMPLAINTS)} />
            <MenuItem label="SOS" onPress={() => navigation.navigate(Routes.DRIVER_SOS)} />
            <MenuItem label="Fazer uma reclamação" onPress={() => navigation.navigate(Routes.DRIVER_COMPLAINTS)} />
          </View>
        </View>

        {/* ── Configurações ── */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Configurações</Text>
          <View style={s.card}>
            <MenuItem label="Alterar senha" onPress={() => navigation.navigate(Routes.DRIVER_EDIT_PROFILE)} />
            <MenuItem label="Segurança e biometria" onPress={() => navigation.navigate(Routes.DRIVER_EDIT_PROFILE)} />
            <MenuItem label="Notificações" onPress={() => navigation.navigate(Routes.DRIVER_NOTIFICATIONS)} />
            <MenuItem label="Som de notificação" onPress={() => navigation.navigate(Routes.DRIVER_SOUND_GALLERY)} />
            <MenuItem label="Preferências de corridas" onPress={() => navigation.navigate(Routes.DRIVER_RIDES)} />
            <MenuItem label="Idioma" onPress={() => navigation.navigate(Routes.DRIVER_LANGUAGE)} />
            <MenuItem label="Sobre o TechDriver" onPress={() => navigation.navigate(Routes.DRIVER_ABOUT)} />
          </View>
        </View>

        {/* ── Conta ── */}
        <View style={[s.section, { marginBottom: 40 }]}>
          <View style={s.card}>
            <MenuItem label="Sair da conta" onPress={() => navigation.navigate(Routes.DRIVER_LOGOUT)} danger />
            <MenuItem label="Excluir conta" onPress={() => navigation.navigate(Routes.DRIVER_DELETE_ACCOUNT)} danger />
          </View>
        </View>

      </ScrollView>
    </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingBottom: 16 },

    header: {
      backgroundColor: c.authSurface,
      paddingHorizontal: 20,
      paddingBottom: 24,
      borderBottomWidth: 1,
      borderBottomColor: c.authBorder,
      alignItems: 'center',
    },
    backBtn: { alignSelf: 'flex-start', padding: 4, marginBottom: 16, marginTop: 8 },
    backText: { fontSize: 30, color: c.text, lineHeight: 34 },

    avatarWrap: { position: 'relative', marginBottom: 14 },
    avatar: {
      width: 84, height: 84, borderRadius: 42,
      backgroundColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: c.turquoise,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.4, shadowRadius: 12, elevation: 8,
    },
    avatarText: { fontSize: 34, fontWeight: '700', color: c.black },
    cameraBtn: {
      position: 'absolute', bottom: 0, right: 0,
      width: 28, height: 28, borderRadius: 14,
      backgroundColor: c.authBg,
      borderWidth: 2, borderColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
    },
    cameraLens: {
      width: 12, height: 12, borderRadius: 6,
      borderWidth: 1.5, borderColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
    },
    cameraLensInner: { width: 4, height: 4, borderRadius: 2, backgroundColor: c.turquoise },

    name: { fontSize: 22, fontWeight: '700', color: c.text, marginBottom: 8 },
    roleBadge: {
      borderWidth: 1, borderColor: c.turquoise,
      borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4,
      marginBottom: 20,
    },
    roleBadgeText: { fontSize: 11, fontWeight: '700', color: c.turquoise, letterSpacing: 1 },

    statsRow: { flexDirection: 'row', alignItems: 'center', width: '100%' },
    statItem: { flex: 1, alignItems: 'center' },
    statValue: { fontSize: 15, fontWeight: '700', color: c.text, marginBottom: 4 },
    statLabel: { fontSize: 11, color: c.authPlaceholder },
    statSep: { width: 1, height: 32, backgroundColor: c.authBorder },

    section: { paddingHorizontal: 20, paddingTop: 24 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10,
    },
    card: {
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      overflow: 'hidden',
    },

    infoRow: { flexDirection: 'row', alignItems: 'center', padding: 14 },
    infoRowBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    infoDot: { width: 8, height: 8, borderRadius: 4, marginRight: 12, flexShrink: 0 },
    infoLabel: { fontSize: 11, color: c.authPlaceholder, marginBottom: 2 },
    infoValue: { fontSize: 14, color: c.text, fontWeight: '500' },

    editBtn: {
      marginTop: 10,
      borderWidth: 1.5, borderColor: c.turquoise,
      borderRadius: 12, paddingVertical: 12, alignItems: 'center',
    },
    editBtnText: { fontSize: 14, fontWeight: '600', color: c.turquoise },

    menuItem: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 16, paddingVertical: 15,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    menuLabel: { flex: 1, fontSize: 15, color: c.text },
    menuChevron: { fontSize: 20, color: c.authTextSecondary, lineHeight: 24 },
    menuDanger: { color: c.error },
  });
}
