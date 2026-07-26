import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';

const PROFILE = {
  name: 'Ana Souza',
  email: 'ana.souza@email.com',
  phone: '(12) 99999-9999',
  cpf: '•••.•••.•••-••',
  birthDate: '15/03/1992',
  memberSince: 'Jan 2024',
  rating: 4.9,
  trips: 47,
  initial: 'A',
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

function MenuItem({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean; last?: boolean }) {
  const s = useThemedStyles(createStyles);
  return (
    <TouchableOpacity style={s.menuItem} onPress={onPress} activeOpacity={0.7}>
      <Text style={[s.menuLabel, danger && s.menuDanger]}>{label}</Text>
      <Text style={[s.menuChevron, danger && s.menuDanger]}>›</Text>
    </TouchableOpacity>
  );
}

function MenuCard({ children }: { children: React.ReactNode }) {
  const s = useThemedStyles(createStyles);
  return <View style={s.card}>{children}</View>;
}

export default function ProfileScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = createStyles(colors);

  return (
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
              onPress={() => navigation.navigate(Routes.PASSENGER_EDIT_PROFILE)}
            >
              <View style={s.cameraLens}>
                <View style={s.cameraLensInner} />
              </View>
            </TouchableOpacity>
          </View>

          <Text style={s.name}>{PROFILE.name}</Text>
          <View style={s.roleBadge}>
            <Text style={s.roleBadgeText}>PASSAGEIRO</Text>
          </View>

          <View style={s.statsRow}>
            <View style={s.statItem}>
              <Text style={s.statValue}>{PROFILE.trips}</Text>
              <Text style={s.statLabel}>Corridas</Text>
            </View>
            <View style={s.statSep} />
            <View style={s.statItem}>
              <Text style={s.statValue}>★ {PROFILE.rating}</Text>
              <Text style={s.statLabel}>Avaliação</Text>
            </View>
            <View style={s.statSep} />
            <View style={s.statItem}>
              <Text style={s.statValue}>{PROFILE.memberSince}</Text>
              <Text style={s.statLabel}>Membro desde</Text>
            </View>
          </View>
        </View>

        {/* ── Informações pessoais ── */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Informações pessoais</Text>
          <MenuCard>
            <InfoRow color={colors.turquoise} label="E-mail" value={PROFILE.email} />
            <InfoRow color={colors.avatarPurple} label="Telefone" value={PROFILE.phone} />
            <InfoRow color={colors.pinOrigin} label="CPF" value={PROFILE.cpf} />
            <InfoRow color={colors.warning} label="Data de nascimento" value={PROFILE.birthDate} last />
          </MenuCard>
          <TouchableOpacity
            style={s.editBtn}
            onPress={() => navigation.navigate(Routes.PASSENGER_EDIT_PROFILE)}
            activeOpacity={0.85}
          >
            <Text style={s.editBtnText}>Editar perfil</Text>
          </TouchableOpacity>
        </View>

        {/* ── Minha conta ── */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Minha conta</Text>
          <MenuCard>
            <MenuItem label="Histórico de corridas" onPress={() => navigation.navigate(Routes.PASSENGER_HISTORY)} />
            <MenuItem label="Carteira" onPress={() => navigation.navigate(Routes.PASSENGER_WALLET)} />
            <MenuItem label="Formas de pagamento" onPress={() => navigation.navigate(Routes.PASSENGER_PAYMENTS)} />
            <MenuItem label="Favoritos" onPress={() => navigation.navigate(Routes.PASSENGER_FAVORITES)} />
            <MenuItem label="Documentos" onPress={() => navigation.navigate(Routes.PASSENGER_EDIT_PROFILE)} />
          </MenuCard>
        </View>

        {/* ── Suporte ── */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Suporte</Text>
          <MenuCard>
            <MenuItem label="FAQ" onPress={() => navigation.navigate(Routes.PASSENGER_FAQ)} />
            <MenuItem label="Chat com suporte" onPress={() => navigation.navigate(Routes.PASSENGER_FAQ)} />
            <MenuItem label="Central de ajuda" onPress={() => navigation.navigate(Routes.PASSENGER_FAQ)} />
            <MenuItem label="Contato" onPress={() => navigation.navigate(Routes.PASSENGER_COMPLAINTS)} />
            <MenuItem label="SOS" onPress={() => navigation.navigate(Routes.PASSENGER_SOS)} />
            <MenuItem label="Fazer uma reclamação" onPress={() => navigation.navigate(Routes.PASSENGER_COMPLAINTS)} />
          </MenuCard>
        </View>

        {/* ── Configurações ── */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Configurações</Text>
          <MenuCard>
            <MenuItem label="Alterar senha" onPress={() => navigation.navigate(Routes.PASSENGER_EDIT_PROFILE)} />
            <MenuItem label="Segurança e biometria" onPress={() => navigation.navigate(Routes.PASSENGER_EDIT_PROFILE)} />
            <MenuItem label="Notificações" onPress={() => navigation.navigate(Routes.PASSENGER_NOTIFICATIONS)} />
            <MenuItem label="Preferências da corrida" onPress={() => navigation.navigate(Routes.PASSENGER_FAVORITES)} />
            <MenuItem label="Idioma" onPress={() => navigation.navigate(Routes.PASSENGER_LANGUAGE)} />
            <MenuItem label="Sobre o TechDriver" onPress={() => navigation.navigate(Routes.PASSENGER_ABOUT)} />
          </MenuCard>
        </View>

        {/* ── Conta ── */}
        <View style={[s.section, { marginBottom: 40 }]}>
          <MenuCard>
            <MenuItem label="Sair da conta" onPress={() => navigation.navigate(Routes.PASSENGER_LOGOUT)} danger />
            <MenuItem label="Excluir conta" onPress={() => navigation.navigate(Routes.PASSENGER_DELETE_ACCOUNT)} danger />
          </MenuCard>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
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
    statValue: { fontSize: 16, fontWeight: '700', color: c.text, marginBottom: 4 },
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
