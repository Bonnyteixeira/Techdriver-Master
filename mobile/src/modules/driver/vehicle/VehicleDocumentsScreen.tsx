import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { Routes } from '@navigation/routes';

type DocStatus = 'approved' | 'pending' | 'rejected' | 'empty';

interface Doc {
  id: string;
  title: string;
  sub: string;
  status: DocStatus;
  expires?: string;
  rejectedReason?: string;
}

const INITIAL_DOCS: Doc[] = [
  {
    id: '1', title: 'CRLV',
    sub: 'Certificado de Registro e Licenciamento',
    status: 'approved', expires: 'Dez 2025',
  },
  {
    id: '2', title: 'Seguro obrigatório (DPVAT)',
    sub: 'Comprovante de pagamento do seguro',
    status: 'approved', expires: 'Mar 2026',
  },
  {
    id: '3', title: 'Vistoria TechDriver',
    sub: 'Laudo de vistoria veicular',
    status: 'approved', expires: 'Jan 2026',
  },
  {
    id: '4', title: 'Licença municipal',
    sub: 'Autorização da prefeitura para transporte',
    status: 'pending',
  },
  {
    id: '5', title: 'Extrato IPVA',
    sub: 'Comprovante de quitação do IPVA',
    status: 'empty',
  },
];

function getStatusColor(colors: ThemeColors): Record<DocStatus, string> {
  return {
    approved: colors.success,
    pending:  colors.warning,
    rejected: colors.error,
    empty:    colors.authBorder,
  };
}
const STATUS_LABEL: Record<DocStatus, string> = {
  approved: 'Aprovado',
  pending:  'Em análise',
  rejected: 'Reprovado',
  empty:    'Não enviado',
};
function getStatusBg(colors: ThemeColors): Record<DocStatus, string> {
  return {
    approved: colors.success + '10',
    pending:  colors.warning + '10',
    rejected: colors.error + '10',
    empty:    colors.authSurface,
  };
}

export default function VehicleDocumentsScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = useThemedStyles(createStyles);
  const STATUS_COLOR = getStatusColor(colors);
  const STATUS_BG = getStatusBg(colors);
  const [docs, setDocs] = useState(INITIAL_DOCS);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);

  const handleUpload = async (id: string) => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permissão necessária', 'Ative o acesso à galeria nas configurações.');
      return;
    }
    setUploading(id);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    setUploading(null);
    if (!result.canceled && result.assets[0]) {
      setDocs((prev) =>
        prev.map((d) => d.id === id ? { ...d, status: 'pending' } : d)
      );
      setExpanded(null);
    }
  };

  const toggle = (id: string) => setExpanded((prev) => (prev === id ? null : id));

  const approved = docs.filter((d) => d.status === 'approved').length;
  const total = docs.length;

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <Text style={s.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Documentos</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>

        {/* Summary */}
        <View style={s.summaryCard}>
          <View style={s.summaryRow}>
            <View style={s.summaryItem}>
              <Text style={s.summaryNum}>{approved}</Text>
              <Text style={s.summaryLbl}>Aprovados</Text>
            </View>
            <View style={s.summaryDivider} />
            <View style={s.summaryItem}>
              <Text style={[s.summaryNum, { color: colors.warning }]}>
                {docs.filter((d) => d.status === 'pending').length}
              </Text>
              <Text style={s.summaryLbl}>Em análise</Text>
            </View>
            <View style={s.summaryDivider} />
            <View style={s.summaryItem}>
              <Text style={[s.summaryNum, { color: colors.authTextSecondary }]}>
                {docs.filter((d) => d.status === 'empty').length}
              </Text>
              <Text style={s.summaryLbl}>Pendentes</Text>
            </View>
          </View>
          <View style={s.progressTrack}>
            <View style={[s.progressFill, { width: `${(approved / total) * 100}%` as any }]} />
          </View>
          <Text style={s.progressLabel}>{approved} de {total} documentos aprovados</Text>
        </View>

        {/* Docs list */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Seus documentos</Text>
          <View style={s.docsList}>
            {docs.map((doc, i) => (
              <View key={doc.id}>
                <TouchableOpacity
                  style={[
                    s.docCard,
                    i > 0 && s.docCardBorder,
                    { backgroundColor: STATUS_BG[doc.status] },
                    expanded === doc.id && s.docCardExpanded,
                  ]}
                  onPress={() => toggle(doc.id)}
                  activeOpacity={0.8}
                >
                  <View style={[s.docStatusBar, { backgroundColor: STATUS_COLOR[doc.status] }]} />
                  <View style={s.docMain}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.docTitle}>{doc.title}</Text>
                      <Text style={s.docSub}>{doc.sub}</Text>
                      {doc.expires && (
                        <Text style={s.docExpires}>Validade: {doc.expires}</Text>
                      )}
                    </View>
                    <View style={s.docRight}>
                      <View style={[s.docPill, { borderColor: STATUS_COLOR[doc.status] + '50' }]}>
                        <Text style={[s.docPillText, { color: STATUS_COLOR[doc.status] }]}>
                          {STATUS_LABEL[doc.status]}
                        </Text>
                      </View>
                      <Text style={s.docChevron}>{expanded === doc.id ? '˄' : '˅'}</Text>
                    </View>
                  </View>

                  {expanded === doc.id && (
                    <View style={s.docActions}>
                      {doc.status === 'rejected' && doc.rejectedReason && (
                        <View style={s.rejectedBox}>
                          <View style={s.rejectedDot} />
                          <Text style={s.rejectedText}>{doc.rejectedReason}</Text>
                        </View>
                      )}
                      <TouchableOpacity
                        style={[
                          s.uploadBtn,
                          doc.status === 'approved' && s.uploadBtnSecondary,
                          uploading === doc.id && s.uploadBtnDisabled,
                        ]}
                        onPress={() => handleUpload(doc.id)}
                        disabled={uploading === doc.id}
                        activeOpacity={0.85}
                      >
                        <Text style={[
                          s.uploadBtnText,
                          doc.status === 'approved' && s.uploadBtnTextSecondary,
                        ]}>
                          {uploading === doc.id ? 'Aguarde…' :
                           doc.status === 'empty' ? 'Enviar documento' :
                           doc.status === 'approved' ? 'Substituir documento' :
                           'Reenviar documento'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </TouchableOpacity>
              </View>
            ))}
          </View>
        </View>

        {/* Info */}
        <View style={[s.section, { marginBottom: 40 }]}>
          <View style={s.infoBox}>
            <View style={s.infoDot} />
            <Text style={s.infoText}>
              Documentos enviados passam por análise em até 2 dias úteis. Mantenha-os atualizados para evitar suspensão da conta.
            </Text>
          </View>
        </View>

      </ScrollView>

      <DevNavBar
        label="Docs Veículo"
        onPrev={() => navigation.navigate(Routes.DRIVER_VEHICLE_PHOTOS)}
        onNext={() => navigation.navigate(Routes.DRIVER_VEHICLE)}
      />
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.authBg },
    scroll: { paddingBottom: 16 },

    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 20, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: colors.authBorder,
      backgroundColor: colors.authSurface,
    },
    backBtn: { padding: 4 },
    backText: { fontSize: 28, color: colors.text, lineHeight: 32 },
    headerTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: colors.text, textAlign: 'center' },

    summaryCard: {
      margin: 20, marginBottom: 0,
      backgroundColor: colors.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: colors.authBorder,
      padding: 18,
    },
    summaryRow: { flexDirection: 'row', marginBottom: 16 },
    summaryItem: { flex: 1, alignItems: 'center' },
    summaryDivider: { width: 1, backgroundColor: colors.authBorder, marginVertical: 4 },
    summaryNum: { fontSize: 24, fontWeight: '800', color: colors.success, marginBottom: 2 },
    summaryLbl: { fontSize: 11, color: colors.authTextSecondary, fontWeight: '600' },
    progressTrack: {
      height: 6, backgroundColor: colors.authBg, borderRadius: 3, overflow: 'hidden', marginBottom: 8,
    },
    progressFill: { height: '100%', backgroundColor: colors.success, borderRadius: 3 },
    progressLabel: { fontSize: 11, color: colors.authTextSecondary, textAlign: 'center' },

    section: { paddingHorizontal: 20, paddingTop: 24 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: colors.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12,
    },

    docsList: {
      borderRadius: 14, borderWidth: 1, borderColor: colors.authBorder, overflow: 'hidden',
    },
    docCard: { position: 'relative' },
    docCardBorder: { borderTopWidth: 1, borderTopColor: colors.authBorder },
    docCardExpanded: {},
    docStatusBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3 },
    docMain: { flexDirection: 'row', alignItems: 'flex-start', padding: 14, paddingLeft: 17 },
    docTitle: { fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 2 },
    docSub: { fontSize: 11, color: colors.authPlaceholder, lineHeight: 16, marginBottom: 4 },
    docExpires: { fontSize: 11, color: colors.authTextSecondary, fontWeight: '500' },
    docRight: { alignItems: 'flex-end', gap: 6, marginLeft: 10 },
    docPill: {
      borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3,
    },
    docPillText: { fontSize: 10, fontWeight: '700' },
    docChevron: { fontSize: 13, color: colors.authPlaceholder },

    docActions: {
      borderTopWidth: 1, borderTopColor: colors.authBorder,
      paddingHorizontal: 14, paddingBottom: 14, paddingTop: 12,
      backgroundColor: colors.authSurface + '80',
    },
    rejectedBox: {
      flexDirection: 'row', alignItems: 'flex-start',
      backgroundColor: colors.error + '12',
      borderRadius: 10, borderWidth: 1, borderColor: colors.error + '30',
      padding: 10, marginBottom: 10,
    },
    rejectedDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.error, marginRight: 8, marginTop: 3, flexShrink: 0 },
    rejectedText: { flex: 1, fontSize: 12, color: colors.error, lineHeight: 17 },
    uploadBtn: {
      backgroundColor: colors.turquoise, borderRadius: 12,
      paddingVertical: 11, alignItems: 'center',
    },
    uploadBtnSecondary: {
      backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.authBorder,
    },
    uploadBtnDisabled: { opacity: 0.5 },
    uploadBtnText: { fontSize: 13, fontWeight: '700', color: colors.black },
    uploadBtnTextSecondary: { color: colors.authTextSecondary },

    infoBox: {
      flexDirection: 'row', alignItems: 'flex-start',
      backgroundColor: colors.turquoise + '10',
      borderRadius: 12, borderWidth: 1, borderColor: colors.turquoise + '25',
      padding: 12,
    },
    infoDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.turquoise, marginRight: 9, marginTop: 4, flexShrink: 0 },
    infoText: { flex: 1, fontSize: 12, color: colors.authTextSecondary, lineHeight: 18 },
  });
}
