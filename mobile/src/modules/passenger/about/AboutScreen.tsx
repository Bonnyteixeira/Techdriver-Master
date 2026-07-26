import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, Linking, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useThemedStyles, ThemeColors } from '@shared/theme';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { Routes } from '@navigation/routes';

const APP_VERSION = '1.0.0';
const BUILD_NUMBER = '100';

type LinkItem = { label: string; url: string };

const LINKS: LinkItem[] = [
  { label: 'Termos de Uso', url: 'https://techdriver.com.br/termos' },
  { label: 'Política de Privacidade', url: 'https://techdriver.com.br/privacidade' },
  { label: 'Licenças de terceiros', url: 'https://techdriver.com.br/licencas' },
];

const SOCIAL: { label: string; handle: string; url: string }[] = [
  { label: 'Instagram', handle: '@techdriver_br', url: 'https://instagram.com/techdriver_br' },
  { label: 'LinkedIn', handle: 'TechDriver Brasil', url: 'https://linkedin.com/company/techdriver' },
];

async function openUrl(url: string) {
  const supported = await Linking.canOpenURL(url);
  if (supported) {
    await Linking.openURL(url);
  } else {
    Alert.alert('Não foi possível abrir o link.');
  }
}

export default function AboutScreen() {
  const navigation = useNavigation<any>();
  const [pressedLink, setPressedLink] = useState<string | null>(null);
  const s = useThemedStyles(createStyles);

  const handleLink = async (item: LinkItem) => {
    setPressedLink(item.label);
    await openUrl(item.url);
    setPressedLink(null);
  };

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
          <Text style={s.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={s.title}>Sobre</Text>
        <View style={s.backBtn} />
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* Logo + identity */}
        <View style={s.identityCard}>
          <View style={s.logoWrap}>
            <View style={s.logoOuter}>
              <View style={s.logoInner}>
                <Text style={s.logoText}>T</Text>
              </View>
            </View>
          </View>
          <Text style={s.appName}>TechDriver</Text>
          <Text style={s.appTagline}>Mobilidade inteligente para passageiros</Text>
          <View style={s.versionBadge}>
            <Text style={s.versionText}>v{APP_VERSION} (build {BUILD_NUMBER})</Text>
          </View>
        </View>

        {/* Description */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Sobre o aplicativo</Text>
          <View style={s.descCard}>
            <Text style={s.descText}>
              A TechDriver é uma plataforma de mobilidade que conecta passageiros a motoristas parceiros
              de forma segura, eficiente e transparente. Nossa missão é transformar a experiência de
              transporte urbano com tecnologia acessível para todos.
            </Text>
            <View style={s.descDivider} />
            <Text style={s.descText}>
              Com recursos como acompanhamento em tempo real, múltiplas formas de pagamento,
              botão SOS e avaliações de corrida, garantimos uma experiência confortável e segura
              do início ao destino.
            </Text>
          </View>
        </View>

        {/* Legal links */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Legal</Text>
          <View style={s.linksCard}>
            {LINKS.map((item, i) => (
              <TouchableOpacity
                key={item.label}
                style={[s.linkRow, i < LINKS.length - 1 && s.linkBorder, pressedLink === item.label && s.linkRowPressed]}
                onPress={() => handleLink(item)}
                activeOpacity={0.75}
              >
                <Text style={s.linkLabel}>{item.label}</Text>
                <Text style={s.linkChevron}>›</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Contact */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Contato</Text>
          <View style={s.linksCard}>
            <TouchableOpacity
              style={[s.linkRow, s.linkBorder]}
              onPress={() => openUrl('mailto:suporte@techdriver.com.br')}
              activeOpacity={0.75}
            >
              <View>
                <Text style={s.linkLabel}>E-mail de suporte</Text>
                <Text style={s.linkSub}>suporte@techdriver.com.br</Text>
              </View>
              <Text style={s.linkChevron}>›</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={s.linkRow}
              onPress={() => openUrl('tel:08009990001')}
              activeOpacity={0.75}
            >
              <View>
                <Text style={s.linkLabel}>Central de atendimento</Text>
                <Text style={s.linkSub}>0800 999 0001 (24h)</Text>
              </View>
              <Text style={s.linkChevron}>›</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Social */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Redes sociais</Text>
          <View style={s.linksCard}>
            {SOCIAL.map((item, i) => (
              <TouchableOpacity
                key={item.label}
                style={[s.linkRow, i < SOCIAL.length - 1 && s.linkBorder]}
                onPress={() => openUrl(item.url)}
                activeOpacity={0.75}
              >
                <View>
                  <Text style={s.linkLabel}>{item.label}</Text>
                  <Text style={s.linkSub}>{item.handle}</Text>
                </View>
                <Text style={s.linkChevron}>›</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Footer */}
        <View style={s.footer}>
          <Text style={s.footerText}>© 2026 TechDriver Tecnologia Ltda.</Text>
          <Text style={s.footerText}>CNPJ 00.000.000/0001-00</Text>
          <Text style={s.footerText}>Todos os direitos reservados.</Text>
        </View>

      </ScrollView>

      <DevNavBar
        label="Sobre"
        onPrev={() => navigation.navigate(Routes.PASSENGER_HOME)}
        onNext={() => navigation.navigate(Routes.PASSENGER_HOME)}
      />
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 16, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    backBtn: { width: 40, alignItems: 'center' },
    backArrow: { fontSize: 28, color: c.turquoise, lineHeight: 32, fontWeight: '300' },
    title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: c.text },

    scroll: { paddingBottom: 16 },

    identityCard: {
      alignItems: 'center',
      paddingVertical: 36, paddingHorizontal: 24,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    logoWrap: { marginBottom: 16 },
    logoOuter: {
      width: 88, height: 88, borderRadius: 24,
      backgroundColor: c.turquoise + '18',
      borderWidth: 1.5, borderColor: c.turquoise + '40',
      alignItems: 'center', justifyContent: 'center',
    },
    logoInner: {
      width: 64, height: 64, borderRadius: 16,
      backgroundColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: c.turquoise,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.5, shadowRadius: 12, elevation: 8,
    },
    logoText: { fontSize: 34, fontWeight: '900', color: c.black },
    appName: { fontSize: 26, fontWeight: '900', color: c.text, marginBottom: 6 },
    appTagline: { fontSize: 14, color: c.authTextSecondary, marginBottom: 14 },
    versionBadge: {
      backgroundColor: c.authSurface,
      borderRadius: 20, borderWidth: 1, borderColor: c.authBorder,
      paddingHorizontal: 14, paddingVertical: 5,
    },
    versionText: { fontSize: 12, color: c.authTextSecondary, fontWeight: '600' },

    section: { paddingHorizontal: 20, paddingTop: 24 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12,
    },

    descCard: {
      backgroundColor: c.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      padding: 16,
    },
    descText: { fontSize: 14, color: c.authTextSecondary, lineHeight: 22 },
    descDivider: { height: 1, backgroundColor: c.authBorder, marginVertical: 12 },

    linksCard: {
      backgroundColor: c.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    linkRow: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 16, paddingVertical: 14,
      justifyContent: 'space-between',
    },
    linkRowPressed: { backgroundColor: c.authBorder + '30' },
    linkBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    linkLabel: { fontSize: 14, fontWeight: '600', color: c.text, marginBottom: 2 },
    linkSub: { fontSize: 12, color: c.turquoise },
    linkChevron: { fontSize: 22, color: c.authTextSecondary, fontWeight: '300' },

    footer: { alignItems: 'center', paddingTop: 32, paddingBottom: 16, gap: 4 },
    footerText: { fontSize: 12, color: c.authPlaceholder, lineHeight: 19 },
  });
}
