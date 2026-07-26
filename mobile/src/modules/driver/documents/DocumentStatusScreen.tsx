import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';

type DocStatus = 'approved' | 'pending' | 'rejected' | 'empty';

type Doc = {
  id: string;
  title: string;
  status: DocStatus;
  expires?: string;
  required: boolean;
};

const DOCS: Doc[] = [
  { id: 'cnh',        title: 'CNH (Carteira de Motorista)',   status: 'approved', expires: 'Ago 2027', required: true },
  { id: 'selfie_cnh', title: 'Selfie com a CNH',              status: 'approved',                      required: true },
  { id: 'background', title: 'Certidão de antecedentes',      status: 'approved', expires: 'Set 2026', required: true },
  { id: 'address',    title: 'Comprovante de residência',      status: 'pending',                       required: true },
  { id: 'photo',      title: 'Foto de perfil',                status: 'approved',                      required: true },
  { id: 'cpf',        title: 'CPF',                           status: 'empty',                         required: false },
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

const STATUS_ICON: Record<DocStatus, string> = {
  approved: '✓',
  pending:  '⏳',
  rejected: '✕',
  empty:    '○',
};

type Step = { label: string; done: boolean; active: boolean };

function buildSteps(docs: Doc[]): Step[] {
  const required = docs.filter((d) => d.required);
  const allApproved = required.every((d) => d.status === 'approved');
  const anyRejected = required.some((d) => d.status === 'rejected');
  const anyPending = required.some((d) => d.status === 'pending');
  const allSent = required.every((d) => d.status !== 'empty');

  return [
    { label: 'Cadastro criado',          done: true,        active: false },
    { label: 'Documentos enviados',      done: allSent,     active: !allSent },
    { label: 'Análise em andamento',     done: allApproved, active: anyPending && !anyRejected },
    { label: 'Conta aprovada para operar', done: allApproved, active: false },
  ];
}

export default function DocumentStatusScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = useThemedStyles(createStyles);
  const STATUS_COLOR = getStatusColor(colors);

  const approved = DOCS.filter((d) => d.status === 'approved').length;
  const pending  = DOCS.filter((d) => d.status === 'pending').length;
  const rejected = DOCS.filter((d) => d.status === 'rejected').length;
  const required = DOCS.filter((d) => d.required);
  const reqDone  = required.filter((d) => d.status === 'approved').length;

  const overallStatus: DocStatus =
    rejected > 0 ? 'rejected' :
    pending  > 0 ? 'pending'  :
    reqDone === required.length ? 'approved' : 'empty';

  const overallColor = STATUS_COLOR[overallStatus];
  const steps = buildSteps(DOCS);

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
          <Text style={s.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={s.title}>Status do cadastro</Text>
        <View style={s.backBtn} />
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* Overall status */}
        <View style={[s.overallCard, { borderColor: overallColor + '30', backgroundColor: overallColor + '0A' }]}>
          <View style={[s.overallCircle, { borderColor: overallColor + '50', backgroundColor: overallColor + '18' }]}>
            <Text style={[s.overallCircleText, { color: overallColor }]}>
              {overallStatus === 'approved' ? '✓' : overallStatus === 'rejected' ? '✕' : overallStatus === 'pending' ? '⏳' : '○'}
            </Text>
          </View>
          <Text style={[s.overallTitle, { color: overallColor }]}>
            {overallStatus === 'approved' ? 'Conta aprovada'      :
             overallStatus === 'rejected' ? 'Ação necessária'     :
             overallStatus === 'pending'  ? 'Em análise'          : 'Documentação incompleta'}
          </Text>
          <Text style={s.overallSub}>
            {overallStatus === 'approved' ? 'Você está habilitado para receber corridas na plataforma.' :
             overallStatus === 'rejected' ? 'Um ou mais documentos foram reprovados. Reenvie para continuar.' :
             overallStatus === 'pending'  ? 'Sua documentação está sendo analisada. Prazo: até 2 dias úteis.' :
             'Envie todos os documentos obrigatórios para ativar sua conta.'}
          </Text>
        </View>

        {/* Progress steps */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Progresso do cadastro</Text>
          <View style={s.stepsCard}>
            {steps.map((step, i) => (
              <View key={i} style={s.stepRow}>
                <View style={s.stepLeft}>
                  <View style={[
                    s.stepCircle,
                    step.done  && s.stepCircleDone,
                    step.active && s.stepCircleActive,
                  ]}>
                    <Text style={[
                      s.stepCircleText,
                      step.done  && s.stepCircleTextDone,
                      step.active && s.stepCircleTextActive,
                    ]}>
                      {step.done ? '✓' : String(i + 1)}
                    </Text>
                  </View>
                  {i < steps.length - 1 && (
                    <View style={[s.stepLine, step.done && s.stepLineDone]} />
                  )}
                </View>
                <Text style={[
                  s.stepLabel,
                  step.done  && s.stepLabelDone,
                  step.active && s.stepLabelActive,
                ]}>
                  {step.label}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Stats row */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Resumo</Text>
          <View style={s.statsRow}>
            {[
              { num: approved, label: 'Aprovados',  color: colors.success },
              { num: pending,  label: 'Em análise', color: colors.warning },
              { num: rejected, label: 'Reprovados', color: colors.error },
            ].map((stat, i) => (
              <View key={i} style={[s.statCard, i > 0 && s.statBorder]}>
                <Text style={[s.statNum, { color: stat.color }]}>{stat.num}</Text>
                <Text style={s.statLabel}>{stat.label}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* All docs list */}
        <View style={[s.section, { marginBottom: 40 }]}>
          <Text style={s.sectionTitle}>Todos os documentos</Text>
          <View style={s.docsCard}>
            {DOCS.map((doc, i) => {
              const sc = STATUS_COLOR[doc.status];
              return (
                <TouchableOpacity
                  key={doc.id}
                  style={[s.docRow, i < DOCS.length - 1 && s.docBorder]}
                  onPress={() => navigation.navigate(Routes.DRIVER_DOCUMENT_DETAILS, { docId: doc.id })}
                  activeOpacity={0.8}
                >
                  <View style={[s.docStatusDot, { backgroundColor: sc }]} />
                  <View style={s.docInfo}>
                    <Text style={s.docTitle}>{doc.title}</Text>
                    {doc.expires && (
                      <Text style={s.docExpires}>Val.: {doc.expires}</Text>
                    )}
                    {!doc.required && (
                      <Text style={s.docOptional}>Opcional</Text>
                    )}
                  </View>
                  <View style={[s.docBadge, { backgroundColor: sc + '18', borderColor: sc + '40' }]}>
                    <Text style={[s.docBadgeIcon, { color: sc }]}>{STATUS_ICON[doc.status]}</Text>
                    <Text style={[s.docBadgeText, { color: sc }]}>{STATUS_LABEL[doc.status]}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

      </ScrollView>

      <DevNavBar
        label="Status Docs"
        onPrev={() => navigation.navigate(Routes.DRIVER_DOCUMENTS)}
        onNext={() => navigation.navigate(Routes.DRIVER_DOCUMENTS)}
      />
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.authBg },
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: colors.authBorder,
  },
  backBtn: { width: 40, alignItems: 'center' },
  backArrow: { fontSize: 28, color: colors.turquoise, lineHeight: 32, fontWeight: '300' },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: colors.text },

  scroll: { paddingBottom: 16 },

  overallCard: {
    margin: 20, marginBottom: 0,
    borderRadius: 20, borderWidth: 1,
    padding: 24, alignItems: 'center',
  },
  overallCircle: {
    width: 64, height: 64, borderRadius: 32,
    borderWidth: 2,
    alignItems: 'center', justifyContent: 'center', marginBottom: 14,
  },
  overallCircleText: { fontSize: 26, fontWeight: '800' },
  overallTitle: { fontSize: 18, fontWeight: '800', marginBottom: 8 },
  overallSub: { fontSize: 13, color: colors.authTextSecondary, textAlign: 'center', lineHeight: 20 },

  section: { paddingHorizontal: 20, paddingTop: 24 },
  sectionTitle: {
    fontSize: 11, fontWeight: '700', color: colors.authTextSecondary,
    textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 14,
  },

  stepsCard: {
    backgroundColor: colors.authSurface,
    borderRadius: 16, borderWidth: 1, borderColor: colors.authBorder,
    padding: 20,
  },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 0 },
  stepLeft: { alignItems: 'center', marginRight: 14, width: 28 },
  stepCircle: {
    width: 28, height: 28, borderRadius: 14,
    borderWidth: 2, borderColor: colors.authBorder,
    backgroundColor: colors.authBg,
    alignItems: 'center', justifyContent: 'center',
  },
  stepCircleDone:   { borderColor: colors.success, backgroundColor: colors.success },
  stepCircleActive: { borderColor: colors.turquoise, backgroundColor: colors.turquoise + '20' },
  stepCircleText: { fontSize: 11, fontWeight: '700', color: colors.authTextSecondary },
  stepCircleTextDone:   { color: colors.text },
  stepCircleTextActive: { color: colors.turquoise },
  stepLine: {
    width: 2, flex: 1, minHeight: 24,
    backgroundColor: colors.authBorder, marginVertical: 2,
  },
  stepLineDone: { backgroundColor: colors.success },
  stepLabel: {
    flex: 1, fontSize: 14, color: colors.authTextSecondary,
    paddingTop: 4, paddingBottom: 20, lineHeight: 20,
  },
  stepLabelDone:   { color: colors.success, fontWeight: '600' },
  stepLabelActive: { color: colors.turquoise, fontWeight: '600' },

  statsRow: {
    flexDirection: 'row',
    backgroundColor: colors.authSurface,
    borderRadius: 16, borderWidth: 1, borderColor: colors.authBorder, overflow: 'hidden',
  },
  statCard: { flex: 1, alignItems: 'center', paddingVertical: 16 },
  statBorder: { borderLeftWidth: 1, borderLeftColor: colors.authBorder },
  statNum: { fontSize: 24, fontWeight: '800', marginBottom: 4 },
  statLabel: { fontSize: 11, color: colors.authTextSecondary, fontWeight: '600' },

  docsCard: {
    backgroundColor: colors.authSurface,
    borderRadius: 16, borderWidth: 1, borderColor: colors.authBorder, overflow: 'hidden',
  },
  docRow: { flexDirection: 'row', alignItems: 'center', padding: 14 },
  docBorder: { borderBottomWidth: 1, borderBottomColor: colors.authBorder },
  docStatusDot: { width: 8, height: 8, borderRadius: 4, marginRight: 12, flexShrink: 0 },
  docInfo: { flex: 1 },
  docTitle: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: 2 },
  docExpires: { fontSize: 11, color: colors.authTextSecondary },
  docOptional: { fontSize: 11, color: colors.authPlaceholder, fontStyle: 'italic' },
  docBadge: {
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 4, gap: 4,
  },
  docBadgeIcon: { fontSize: 11, fontWeight: '800' },
  docBadgeText: { fontSize: 11, fontWeight: '700' },
  });
}
