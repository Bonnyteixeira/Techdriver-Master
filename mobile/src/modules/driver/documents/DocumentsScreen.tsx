import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';

type DocStatus = 'approved' | 'pending' | 'rejected' | 'empty';

interface Doc {
  id: string;
  title: string;
  sub: string;
  status: DocStatus;
  expires?: string;
  required: boolean;
}

const DOCS: Doc[] = [
  {
    id: 'cnh',
    title: 'CNH (Carteira de Motorista)',
    sub: 'Categoria B ou superior, dentro da validade',
    status: 'approved',
    expires: 'Ago 2027',
    required: true,
  },
  {
    id: 'selfie_cnh',
    title: 'Selfie com a CNH',
    sub: 'Foto segurando o documento aberto',
    status: 'approved',
    required: true,
  },
  {
    id: 'background',
    title: 'Certidão de antecedentes',
    sub: 'Emitida há menos de 90 dias',
    status: 'approved',
    expires: 'Set 2026',
    required: true,
  },
  {
    id: 'address',
    title: 'Comprovante de residência',
    sub: 'Conta de luz, água ou gás — últimos 3 meses',
    status: 'pending',
    required: true,
  },
  {
    id: 'photo',
    title: 'Foto de perfil',
    sub: 'Rosto visível, fundo claro, sem óculos escuros',
    status: 'approved',
    required: true,
  },
  {
    id: 'cpf',
    title: 'CPF',
    sub: 'Documento do CPF ou comprovante da Receita Federal',
    status: 'empty',
    required: false,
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

export default function DocumentsScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = useThemedStyles(createStyles);
  const STATUS_COLOR = getStatusColor(colors);

  const approved  = DOCS.filter((d) => d.status === 'approved').length;
  const pending   = DOCS.filter((d) => d.status === 'pending').length;
  const rejected  = DOCS.filter((d) => d.status === 'rejected').length;
  const empty     = DOCS.filter((d) => d.status === 'empty').length;
  const required  = DOCS.filter((d) => d.required);
  const reqDone   = required.filter((d) => d.status === 'approved').length;

  const overallStatus: DocStatus =
    rejected > 0 ? 'rejected' :
    pending  > 0 ? 'pending'  :
    reqDone === required.length ? 'approved' : 'empty';

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <Text style={s.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Gerenciar Documentos</Text>
        <TouchableOpacity onPress={() => navigation.navigate(Routes.DRIVER_DOCUMENT_STATUS)}>
          <Text style={s.statusLink}>Status</Text>
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>

        {/* Summary card */}
        <View style={s.summaryCard}>
          <View style={s.summaryTop}>
            <View style={{ flex: 1 }}>
              <Text style={s.summaryTitle}>Cadastro do motorista</Text>
              <View style={[s.overallBadge, { borderColor: STATUS_COLOR[overallStatus] + '50', backgroundColor: STATUS_COLOR[overallStatus] + '12' }]}>
                <View style={[s.overallDot, { backgroundColor: STATUS_COLOR[overallStatus] }]} />
                <Text style={[s.overallText, { color: STATUS_COLOR[overallStatus] }]}>
                  {overallStatus === 'approved' ? 'Conta aprovada para operar' :
                   overallStatus === 'pending'  ? 'Documentação em análise' :
                   overallStatus === 'rejected' ? 'Ação necessária' :
                   'Documentação incompleta'}
                </Text>
              </View>
            </View>
          </View>
          <View style={s.summaryStats}>
            <View style={s.statItem}>
              <Text style={[s.statNum, { color: colors.success }]}>{approved}</Text>
              <Text style={s.statLbl}>Aprovados</Text>
            </View>
            <View style={s.statDivider} />
            <View style={s.statItem}>
              <Text style={[s.statNum, { color: colors.warning }]}>{pending}</Text>
              <Text style={s.statLbl}>Em análise</Text>
            </View>
            <View style={s.statDivider} />
            <View style={s.statItem}>
              <Text style={[s.statNum, { color: colors.error }]}>{rejected}</Text>
              <Text style={s.statLbl}>Reprovados</Text>
            </View>
            <View style={s.statDivider} />
            <View style={s.statItem}>
              <Text style={[s.statNum, { color: colors.authTextSecondary }]}>{empty}</Text>
              <Text style={s.statLbl}>Pendentes</Text>
            </View>
          </View>
          <View style={s.progressTrack}>
            <View style={[s.progressFill, { width: `${(approved / DOCS.length) * 100}%` as any }]} />
          </View>
          <Text style={s.progressLabel}>{approved} de {DOCS.length} documentos aprovados</Text>
        </View>

        {/* Required docs */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Documentos obrigatórios</Text>
          <View style={s.docsList}>
            {DOCS.filter((d) => d.required).map((doc, i, arr) => (
              <TouchableOpacity
                key={doc.id}
                style={[s.docRow, i < arr.length - 1 && s.docBorder]}
                onPress={() => navigation.navigate(Routes.DRIVER_DOCUMENT_DETAILS, { docId: doc.id })}
                activeOpacity={0.8}
              >
                <View style={[s.docBar, { backgroundColor: STATUS_COLOR[doc.status] }]} />
                <View style={s.docContent}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.docTitle}>{doc.title}</Text>
                    <Text style={s.docSub} numberOfLines={1}>{doc.sub}</Text>
                    {doc.expires && (
                      <Text style={s.docExpires}>Val.: {doc.expires}</Text>
                    )}
                  </View>
                  <View style={s.docRight}>
                    <View style={[s.pill, { borderColor: STATUS_COLOR[doc.status] + '50' }]}>
                      <Text style={[s.pillText, { color: STATUS_COLOR[doc.status] }]}>
                        {STATUS_LABEL[doc.status]}
                      </Text>
                    </View>
                    <Text style={s.chevron}>›</Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Optional docs */}
        <View style={[s.section, { marginBottom: 40 }]}>
          <Text style={s.sectionTitle}>Documentos opcionais</Text>
          <View style={s.docsList}>
            {DOCS.filter((d) => !d.required).map((doc, i, arr) => (
              <TouchableOpacity
                key={doc.id}
                style={[s.docRow, i < arr.length - 1 && s.docBorder]}
                onPress={() => navigation.navigate(Routes.DRIVER_UPLOAD_DOCUMENT, { docId: doc.id })}
                activeOpacity={0.8}
              >
                <View style={[s.docBar, { backgroundColor: STATUS_COLOR[doc.status] }]} />
                <View style={s.docContent}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.docTitle}>{doc.title}</Text>
                    <Text style={s.docSub} numberOfLines={1}>{doc.sub}</Text>
                  </View>
                  <View style={s.docRight}>
                    <View style={[s.pill, { borderColor: STATUS_COLOR[doc.status] + '50' }]}>
                      <Text style={[s.pillText, { color: STATUS_COLOR[doc.status] }]}>
                        {STATUS_LABEL[doc.status]}
                      </Text>
                    </View>
                    <Text style={s.chevron}>›</Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>

      </ScrollView>

      <DevNavBar
        label="Documentos"
        onPrev={() => navigation.navigate(Routes.DRIVER_HOME)}
        onNext={() => navigation.navigate(Routes.DRIVER_DOCUMENT_STATUS)}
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
      paddingHorizontal: 16, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: colors.authBorder,
    },
    backBtn: { width: 40, alignItems: 'center' },
    backText: { fontSize: 28, color: colors.turquoise, lineHeight: 32, fontWeight: '300' },
    headerTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: colors.text, textAlign: 'center' },
    statusLink: { fontSize: 13, color: colors.turquoise, fontWeight: '600', paddingRight: 4 },

    summaryCard: {
      margin: 20, marginBottom: 0,
      backgroundColor: colors.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: colors.authBorder,
      padding: 18,
    },
    summaryTop: { marginBottom: 16 },
    summaryTitle: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: 8 },
    overallBadge: {
      flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start',
      borderRadius: 10, borderWidth: 1,
      paddingHorizontal: 10, paddingVertical: 5,
    },
    overallDot: { width: 7, height: 7, borderRadius: 3.5, marginRight: 7 },
    overallText: { fontSize: 12, fontWeight: '700' },

    summaryStats: { flexDirection: 'row', marginBottom: 14 },
    statItem: { flex: 1, alignItems: 'center' },
    statDivider: { width: 1, backgroundColor: colors.authBorder, marginVertical: 2 },
    statNum: { fontSize: 22, fontWeight: '800', marginBottom: 2 },
    statLbl: { fontSize: 10, color: colors.authTextSecondary, fontWeight: '600' },

    progressTrack: { height: 5, backgroundColor: colors.authBg, borderRadius: 3, overflow: 'hidden', marginBottom: 6 },
    progressFill: { height: '100%', backgroundColor: colors.success, borderRadius: 3 },
    progressLabel: { fontSize: 11, color: colors.authTextSecondary, textAlign: 'center' },

    section: { paddingHorizontal: 20, paddingTop: 24 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: colors.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12,
    },

    docsList: {
      backgroundColor: colors.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: colors.authBorder, overflow: 'hidden',
    },
    docRow: { flexDirection: 'row', alignItems: 'stretch' },
    docBorder: { borderBottomWidth: 1, borderBottomColor: colors.authBorder },
    docBar: { width: 3, flexShrink: 0 },
    docContent: { flex: 1, flexDirection: 'row', alignItems: 'center', padding: 13, paddingLeft: 13 },
    docTitle: { fontSize: 13, fontWeight: '700', color: colors.text, marginBottom: 2 },
    docSub: { fontSize: 11, color: colors.authPlaceholder, marginBottom: 2 },
    docExpires: { fontSize: 11, color: colors.authTextSecondary, fontWeight: '500' },
    docRight: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 8 },
    pill: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3 },
    pillText: { fontSize: 10, fontWeight: '700' },
    chevron: { fontSize: 18, color: colors.authTextSecondary, lineHeight: 22 },
  });
}
