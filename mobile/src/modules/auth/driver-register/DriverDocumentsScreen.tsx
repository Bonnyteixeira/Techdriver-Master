import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { StepHeader } from '@shared/components/StepHeader';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { useThemedStyles, useTheme, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { useRegisterStore } from '../register.store';

const STATIC_DOCS = [
  { type: 'cnh', label: 'CNH', sub: 'Carteira Nacional de Habilitacao' },
  { type: 'crlv', label: 'CRLV', sub: 'Certificado de Registro do Veiculo' },
  { type: 'address_proof', label: 'Comprovante de Endereco', sub: 'Conta de luz, agua ou telefone' },
  { type: 'criminal_record', label: 'Antecedentes Criminais', sub: 'Certidao negativa' },
];

function DocItem({ label, sub, uploaded, onUpload }: { label: string; sub: string; uploaded: boolean; onUpload: () => void }) {
  const { colors } = useTheme();
  const s = StyleSheet.create({
    row: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      backgroundColor: colors.authSurface, borderRadius: 14,
      padding: 16, marginBottom: 12,
      borderWidth: 1, borderColor: colors.authBorder,
    },
    info: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 12 },
    dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.authBorder, marginRight: 12, flexShrink: 0 },
    dotDone: { backgroundColor: colors.turquoise },
    label: { fontSize: 14, color: colors.text, fontWeight: '600', marginBottom: 2 },
    sub: { fontSize: 12, color: colors.authTextSecondary },
    btn: {
      paddingHorizontal: 14, paddingVertical: 8,
      borderRadius: 8, borderWidth: 1.5, borderColor: colors.turquoise,
    },
    btnDone: { borderColor: colors.turquoise, backgroundColor: colors.turquoise + '22' },
    btnText: { fontSize: 13, fontWeight: '600', color: colors.turquoise },
    btnTextDone: { color: colors.turquoise },
  });
  return (
    <View style={s.row}>
      <View style={s.info}>
        <View style={[s.dot, uploaded && s.dotDone]} />
        <View>
          <Text style={s.label}>{label}</Text>
          <Text style={s.sub}>{sub}</Text>
        </View>
      </View>
      <TouchableOpacity style={[s.btn, uploaded && s.btnDone]} onPress={onUpload} activeOpacity={0.8}>
        <Text style={[s.btnText, uploaded && s.btnTextDone]}>
          {uploaded ? 'Enviado' : 'Enviar'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    scroll: { flexGrow: 1, padding: 24, paddingBottom: 40 },
    title: { fontSize: 26, fontWeight: '700', color: c.text, marginBottom: 20 },
    titleAccent: { color: c.turquoise },
    section: { fontSize: 14, fontWeight: '700', color: c.turquoise, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 16 },
    notice: {
      backgroundColor: c.authSurface, borderRadius: 12,
      padding: 14, marginBottom: 20,
      borderLeftWidth: 3, borderLeftColor: c.turquoise,
      borderWidth: 1, borderColor: c.authBorder,
    },
    noticeText: { fontSize: 13, color: c.authTextSecondary, lineHeight: 20 },
    btnPrimary: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center', marginTop: 8,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnDisabled: { opacity: 0.4 },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
  });
}

export default function DriverDocumentsScreen() {
  const navigation = useNavigation<any>();
  const { driver, setDriverDocument } = useRegisterStore();
  const styles = useThemedStyles(createStyles);

  const uploadDoc = async (type: string) => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permissao necessaria', 'Ative o acesso a galeria nas configuracoes.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) setDriverDocument(type, result.assets[0].uri);
  };

  const allUploaded = STATIC_DOCS.every((d) => !!driver.documents[d.type]);

  const handleNext = () => {
    if (!allUploaded) {
      Alert.alert('Documentos pendentes', 'Envie todos os documentos para continuar.');
      return;
    }
    navigation.navigate(Routes.DRIVER_BANKING_REGISTER);
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <StepHeader current={3} total={6} onBack={() => navigation.goBack()} />

        <Text style={styles.title}>
          Cadastro <Text style={styles.titleAccent}>Motorista</Text>
        </Text>
        <Text style={styles.section}>Documentos</Text>

        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            Os documentos exigidos sao definidos pela franquia da sua cidade e podem variar.
          </Text>
        </View>

        {STATIC_DOCS.map((d) => (
          <DocItem
            key={d.type} label={d.label} sub={d.sub}
            uploaded={!!driver.documents[d.type]}
            onUpload={() => uploadDoc(d.type)}
          />
        ))}

        <TouchableOpacity
          style={[styles.btnPrimary, !allUploaded && styles.btnDisabled]}
          onPress={handleNext} activeOpacity={0.85}
        >
          <Text style={styles.btnText}>Continuar  →</Text>
        </TouchableOpacity>
      </ScrollView>
      <DevNavBar
        label="Mot. 3/6 — Docs"
        onPrev={() => navigation.navigate(Routes.DRIVER_DATA)}
        onNext={() => navigation.navigate(Routes.DRIVER_BANKING_REGISTER)}
      />
    </SafeAreaView>
  );
}
