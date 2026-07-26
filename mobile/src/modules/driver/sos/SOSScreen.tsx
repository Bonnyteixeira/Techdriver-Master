import React, { useState, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Animated } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { Routes } from '@navigation/routes';

const TIPS = [
  'Mantenha as portas travadas enquanto aguarda o passageiro confirmar embarque.',
  'Confira a identidade do passageiro (nome e foto no app) antes de iniciar a corrida.',
  'Em caso de comportamento suspeito, cancele a corrida e vá a local movimentado.',
  'Evite rotas isoladas em horários de baixo movimento.',
  'Compartilhe sua localização com um contato de emergência durante corridas noturnas.',
];

function PulseButton({ onPress, activated }: { onPress: () => void; activated: boolean }) {
  const pb = useThemedStyles(createPbStyles);
  const ring1 = useRef(new Animated.Value(1)).current;
  const ring1Op = useRef(new Animated.Value(0.5)).current;
  const ring2 = useRef(new Animated.Value(1)).current;
  const ring2Op = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    if (activated) return;
    const anim = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(ring1, { toValue: 1.5, duration: 900, useNativeDriver: true }),
          Animated.timing(ring1, { toValue: 1, duration: 0, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.timing(ring1Op, { toValue: 0, duration: 900, useNativeDriver: true }),
          Animated.timing(ring1Op, { toValue: 0.5, duration: 0, useNativeDriver: true }),
        ]),
      ])
    );
    const anim2 = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.delay(450),
          Animated.timing(ring2, { toValue: 1.5, duration: 900, useNativeDriver: true }),
          Animated.timing(ring2, { toValue: 1, duration: 0, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.delay(450),
          Animated.timing(ring2Op, { toValue: 0, duration: 900, useNativeDriver: true }),
          Animated.timing(ring2Op, { toValue: 0.3, duration: 0, useNativeDriver: true }),
        ]),
      ])
    );
    anim.start();
    anim2.start();
    return () => { anim.stop(); anim2.stop(); };
  }, [activated]);

  if (activated) {
    return (
      <View style={pb.wrap}>
        <View style={[pb.btn, pb.btnActivated]}>
          <Text style={pb.checkMark}>✓</Text>
          <Text style={pb.btnTextActivated}>Ajuda acionada</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={pb.wrap}>
      <Animated.View style={[pb.ring, { transform: [{ scale: ring2 }], opacity: ring2Op }]} />
      <Animated.View style={[pb.ring, pb.ring1, { transform: [{ scale: ring1 }], opacity: ring1Op }]} />
      <TouchableOpacity style={pb.btn} onPress={onPress} activeOpacity={0.85}>
        <Text style={pb.btnLabel}>SOS</Text>
        <Text style={pb.btnSub}>Toque para emergência</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function SOSScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = createStyles(colors);
  const [activated, setActivated] = useState(false);

  const EMERGENCY_CONTACTS = [
    { id: '1', label: 'Polícia Militar',        number: '190',           color: colors.pinOrigin },
    { id: '2', label: 'SAMU',                   number: '192',           color: colors.warning },
    { id: '3', label: 'Bombeiros',              number: '193',           color: colors.warning },
    { id: '4', label: 'Suporte TechDriver 24h', number: '0800 999 0001', color: colors.turquoise },
  ];

  const handleSOS = () => setActivated(true);
  const handleCancel = () => setActivated(false);

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
          <Text style={s.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Segurança — SOS</Text>
        <View style={s.backBtn} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>

        <View style={s.sosArea}>
          {activated ? (
            <View style={s.activatedBanner}>
              <View style={s.activatedDot} />
              <Text style={s.activatedText}>
                Alerta enviado! O suporte TechDriver foi notificado. Sua localização está sendo compartilhada em tempo real.
              </Text>
            </View>
          ) : (
            <Text style={s.sosHint}>
              Em caso de emergência durante uma corrida, pressione o botão para acionar o suporte e compartilhar sua localização.
            </Text>
          )}

          <PulseButton onPress={handleSOS} activated={activated} />

          {activated && (
            <TouchableOpacity style={s.cancelBtn} onPress={handleCancel} activeOpacity={0.8}>
              <Text style={s.cancelBtnText}>Cancelar alerta (falso alarme)</Text>
            </TouchableOpacity>
          )}
        </View>

        {activated && (
          <View style={s.locationCard}>
            <View style={s.locationDotWrap}>
              <View style={s.locationDot} />
              <View style={s.locationPulse} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.locationTitle}>Localização sendo compartilhada</Text>
              <Text style={s.locationSub}>Suporte e contatos de emergência recebem sua posição em tempo real</Text>
            </View>
          </View>
        )}

        <View style={s.section}>
          <Text style={s.sectionTitle}>Contatos de emergência</Text>
          <View style={s.contactsCard}>
            {EMERGENCY_CONTACTS.map((c, i) => (
              <View key={c.id} style={[s.contactRow, i < EMERGENCY_CONTACTS.length - 1 && s.contactBorder]}>
                <View style={[s.contactDot, { backgroundColor: c.color }]} />
                <View style={{ flex: 1 }}>
                  <Text style={s.contactLabel}>{c.label}</Text>
                </View>
                <TouchableOpacity style={[s.callBtn, { borderColor: c.color + '50', backgroundColor: c.color + '12' }]}>
                  <Text style={[s.callBtnText, { color: c.color }]}>{c.number}</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        </View>

        <View style={[s.section, { marginBottom: 40 }]}>
          <Text style={s.sectionTitle}>Dicas de segurança para motoristas</Text>
          <View style={s.tipsCard}>
            {TIPS.map((tip, i) => (
              <View key={i} style={[s.tipRow, i < TIPS.length - 1 && s.tipBorder]}>
                <View style={s.tipNumber}>
                  <Text style={s.tipNumberText}>{i + 1}</Text>
                </View>
                <Text style={s.tipText}>{tip}</Text>
              </View>
            ))}
          </View>
        </View>

      </ScrollView>

      <DevNavBar
        label="SOS"
        onPrev={() => navigation.navigate(Routes.DRIVER_HOME)}
        onNext={() => navigation.navigate(Routes.DRIVER_HOME)}
      />
    </SafeAreaView>
  );
}

function createPbStyles(c: ThemeColors) {
  return StyleSheet.create({
    wrap: { alignItems: 'center', justifyContent: 'center', height: 200 },
    ring: {
      position: 'absolute',
      width: 140, height: 140, borderRadius: 70,
      borderWidth: 2, borderColor: c.turquoise,
    },
    ring1: { borderColor: c.turquoise + '80' },
    btn: {
      width: 120, height: 120, borderRadius: 60,
      backgroundColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: c.turquoise,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.55, shadowRadius: 20, elevation: 14,
    },
    btnActivated: { backgroundColor: c.success, shadowColor: c.success },
    btnLabel: { fontSize: 28, fontWeight: '900', color: c.black, letterSpacing: 2 },
    btnSub: { fontSize: 10, color: 'rgba(0,0,0,0.6)', marginTop: 4, textAlign: 'center' },
    checkMark: { fontSize: 32, color: c.text, fontWeight: '900' },
    btnTextActivated: { fontSize: 12, fontWeight: '700', color: c.text, marginTop: 4 },
  });
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    scroll: { paddingBottom: 16 },

    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 16, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    backBtn: { width: 40, alignItems: 'center' },
    backText: { fontSize: 28, color: c.turquoise, lineHeight: 32, fontWeight: '300' },
    headerTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: c.text, textAlign: 'center' },

    sosArea: {
      alignItems: 'center',
      paddingHorizontal: 32, paddingTop: 28, paddingBottom: 16,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    sosHint: { fontSize: 14, color: c.authTextSecondary, textAlign: 'center', lineHeight: 21, marginBottom: 8 },
    activatedBanner: {
      flexDirection: 'row', alignItems: 'flex-start',
      backgroundColor: c.success + '12',
      borderRadius: 12, borderWidth: 1, borderColor: c.success + '30',
      padding: 12, marginBottom: 8, width: '100%',
    },
    activatedDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.success, marginRight: 8, marginTop: 3, flexShrink: 0 },
    activatedText: { flex: 1, fontSize: 13, color: c.success, lineHeight: 19 },
    cancelBtn: {
      marginTop: 12, borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 12, paddingVertical: 10, paddingHorizontal: 20,
    },
    cancelBtnText: { fontSize: 13, color: c.authTextSecondary },

    locationCard: {
      flexDirection: 'row', alignItems: 'center',
      marginHorizontal: 20, marginTop: 16,
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.turquoise + '30',
      padding: 14,
    },
    locationDotWrap: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', marginRight: 12, flexShrink: 0 },
    locationDot: {
      position: 'absolute',
      width: 12, height: 12, borderRadius: 6, backgroundColor: c.turquoise,
    },
    locationPulse: {
      width: 28, height: 28, borderRadius: 14,
      borderWidth: 1.5, borderColor: c.turquoise + '50',
    },
    locationTitle: { fontSize: 13, fontWeight: '700', color: c.turquoise, marginBottom: 3 },
    locationSub: { fontSize: 12, color: c.authTextSecondary, lineHeight: 17 },

    section: { paddingHorizontal: 20, paddingTop: 24 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12,
    },

    contactsCard: {
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    contactRow: { flexDirection: 'row', alignItems: 'center', padding: 14 },
    contactBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    contactDot: { width: 10, height: 10, borderRadius: 5, marginRight: 12, flexShrink: 0 },
    contactLabel: { fontSize: 14, color: c.text, fontWeight: '500' },
    callBtn: {
      borderWidth: 1, borderRadius: 10,
      paddingHorizontal: 12, paddingVertical: 6,
    },
    callBtnText: { fontSize: 13, fontWeight: '700' },

    tipsCard: {
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    tipRow: { flexDirection: 'row', alignItems: 'flex-start', padding: 14 },
    tipBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    tipNumber: {
      width: 22, height: 22, borderRadius: 11,
      backgroundColor: c.turquoise + '20',
      borderWidth: 1, borderColor: c.turquoise + '40',
      alignItems: 'center', justifyContent: 'center',
      marginRight: 12, flexShrink: 0, marginTop: 1,
    },
    tipNumberText: { fontSize: 11, fontWeight: '700', color: c.turquoise },
    tipText: { flex: 1, fontSize: 13, color: c.authTextSecondary, lineHeight: 20 },
  });
}
