import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';

type DocStatus = 'approved' | 'pending' | 'rejected' | 'empty';

type DocInfo = {
  title: string;
  sub: string;
  status: DocStatus;
  expires?: string;
  rejectionReason?: string;
  uploadedAt?: string;
  guidelines: string[];
};

const DOC_CATALOG: Record<string, DocInfo> = {
  cnh: {
    title: 'CNH (Carteira de Motorista)',
    sub: 'Categoria B ou superior, dentro da validade',
    status: 'approved',
    expires: 'Ago 2027',
    uploadedAt: '10/01/2026',
    guidelines: [
      'Foto nítida do documento completo, sem cortes',
      'Categoria B, C, D ou E',
      'CNH dentro do prazo de validade',
      'Documento não amassado ou rasgado',
    ],
  },
  selfie_cnh: {
    title: 'Selfie com a CNH',
    sub: 'Foto segurando o documento aberto',
    status: 'approved',
    uploadedAt: '10/01/2026',
    guidelines: [
      'Rosto e CNH visíveis na mesma foto',
      'Documento aberto na página da foto',
      'Boa iluminação, sem reflexos',
      'Expressão neutra, sem óculos escuros',
    ],
  },
  background: {
    title: 'Certidão de antecedentes',
    sub: 'Emitida há menos de 90 dias',
    status: 'approved',
    expires: 'Set 2026',
    uploadedAt: '10/01/2026',
    guidelines: [
      'Certidão emitida pela Secretaria de Segurança Pública',
      'Data de emissão de no máximo 90 dias',
      'Documento original ou cópia autenticada',
      'Todas as páginas do documento',
    ],
  },
  address: {
    title: 'Comprovante de residência',
    sub: 'Conta de luz, água ou gás — últimos 3 meses',
    status: 'pending',
    uploadedAt: '25/06/2026',
    guidelines: [
      'Conta de luz, água, gás ou telefone fixo',
      'Emitido nos últimos 3 meses',
      'Nome do motorista ou familiar direto',
      'Endereço completo visível',
    ],
  },
  photo: {
    title: 'Foto de perfil',
    sub: 'Rosto visível, fundo claro, sem óculos escuros',
    status: 'approved',
    uploadedAt: '10/01/2026',
    guidelines: [
      'Foto recente (últimos 6 meses)',
      'Rosto centralizado e bem iluminado',
      'Fundo branco ou claro',
      'Sem óculos escuros ou bonés',
    ],
  },
  cpf: {
    title: 'CPF',
    sub: 'Documento do CPF ou comprovante da Receita Federal',
    status: 'empty',
    guidelines: [
      'Cartão físico do CPF ou',
      'Comprovante emitido pelo site da Receita Federal',
      'Número do CPF visível',
      'Documento sem rasuras',
    ],
  },
};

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
  empty:    '—',
};

export default function DocumentDetailsScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { colors } = useTheme();
  const s = useThemedStyles(createStyles);
  const STATUS_COLOR = getStatusColor(colors);
  const docId = (route.params?.docId as string) ?? 'cnh';
  const doc = DOC_CATALOG[docId] ?? DOC_CATALOG.cnh;
  const statusColor = STATUS_COLOR[doc.status];

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
          <Text style={s.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={s.title} numberOfLines={1}>{doc.title}</Text>
        <View style={s.backBtn} />
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* Status banner */}
        <View style={[s.statusBanner, { borderColor: statusColor + '30', backgroundColor: statusColor + '10' }]}>
          <View style={[s.statusIconWrap, { borderColor: statusColor + '50', backgroundColor: statusColor + '20' }]}>
            <Text style={[s.statusIcon, { color: statusColor }]}>{STATUS_ICON[doc.status]}</Text>
          </View>
          <View style={s.statusInfo}>
            <Text style={[s.statusLabel, { color: statusColor }]}>{STATUS_LABEL[doc.status]}</Text>
            <Text style={s.statusSub}>
              {doc.status === 'approved' && 'Documento verificado e aceito pela plataforma.'}
              {doc.status === 'pending'  && 'Em análise pela equipe TechDriver. Prazo: até 2 dias úteis.'}
              {doc.status === 'rejected' && 'Documento reprovado. Reenvio necessário.'}
              {doc.status === 'empty'    && 'Nenhum documento enviado ainda.'}
            </Text>
          </View>
        </View>

        {/* Rejection reason */}
        {doc.status === 'rejected' && doc.rejectionReason && (
          <View style={s.rejectionCard}>
            <Text style={s.rejectionTitle}>Motivo da reprovação</Text>
            <Text style={s.rejectionText}>{doc.rejectionReason}</Text>
          </View>
        )}

        {/* Metadata */}
        {(doc.uploadedAt || doc.expires) && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>Informações</Text>
            <View style={s.metaCard}>
              {doc.uploadedAt && (
                <View style={[s.metaRow, doc.expires && s.metaBorder]}>
                  <Text style={s.metaLabel}>Enviado em</Text>
                  <Text style={s.metaValue}>{doc.uploadedAt}</Text>
                </View>
              )}
              {doc.expires && (
                <View style={s.metaRow}>
                  <Text style={s.metaLabel}>Válido até</Text>
                  <Text style={[s.metaValue, { color: colors.turquoise }]}>{doc.expires}</Text>
                </View>
              )}
            </View>
          </View>
        )}

        {/* Uploaded image placeholder */}
        {doc.status !== 'empty' && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>Documento enviado</Text>
            <View style={s.imageCard}>
              <View style={s.imagePlaceholder}>
                <Text style={s.imagePlaceholderIcon}>📄</Text>
                <Text style={s.imagePlaceholderText}>Pré-visualização do documento</Text>
                <Text style={s.imagePlaceholderSub}>Imagem disponível após aprovação inicial</Text>
              </View>
            </View>
          </View>
        )}

        {/* Guidelines */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Requisitos do documento</Text>
          <View style={s.guidelinesCard}>
            {doc.guidelines.map((g, i) => (
              <View key={i} style={[s.guidelineRow, i < doc.guidelines.length - 1 && s.guidelineBorder]}>
                <View style={s.guidelineDot} />
                <Text style={s.guidelineText}>{g}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Action */}
        <View style={[s.section, { marginBottom: 40 }]}>
          {(doc.status === 'empty' || doc.status === 'rejected') && (
            <TouchableOpacity
              style={s.uploadBtn}
              onPress={() => navigation.navigate(Routes.DRIVER_UPLOAD_DOCUMENT, { docId })}
              activeOpacity={0.85}
            >
              <Text style={s.uploadBtnText}>
                {doc.status === 'rejected' ? 'Reenviar documento' : 'Enviar documento'}
              </Text>
            </TouchableOpacity>
          )}
          {doc.status === 'approved' && (
            <TouchableOpacity
              style={s.updateBtn}
              onPress={() => navigation.navigate(Routes.DRIVER_UPLOAD_DOCUMENT, { docId })}
              activeOpacity={0.8}
            >
              <Text style={s.updateBtnText}>Atualizar documento</Text>
            </TouchableOpacity>
          )}
        </View>

      </ScrollView>

      <DevNavBar
        label="Detalhes"
        onPrev={() => navigation.navigate(Routes.DRIVER_DOCUMENTS)}
        onNext={() => navigation.navigate(Routes.DRIVER_UPLOAD_DOCUMENT, { docId })}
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
    title: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700', color: colors.text },

    scroll: { paddingBottom: 16 },

    statusBanner: {
      flexDirection: 'row', alignItems: 'center',
      margin: 20, marginBottom: 0,
      borderRadius: 16, borderWidth: 1,
      padding: 16,
    },
    statusIconWrap: {
      width: 48, height: 48, borderRadius: 24,
      borderWidth: 1.5,
      alignItems: 'center', justifyContent: 'center', marginRight: 14, flexShrink: 0,
    },
    statusIcon: { fontSize: 20, fontWeight: '800' },
    statusInfo: { flex: 1 },
    statusLabel: { fontSize: 16, fontWeight: '800', marginBottom: 4 },
    statusSub: { fontSize: 13, color: colors.authTextSecondary, lineHeight: 19 },

    rejectionCard: {
      marginHorizontal: 20, marginTop: 14,
      backgroundColor: colors.error + '10',
      borderRadius: 14, borderWidth: 1, borderColor: colors.error + '30',
      padding: 14,
    },
    rejectionTitle: { fontSize: 12, fontWeight: '700', color: colors.error, marginBottom: 6 },
    rejectionText: { fontSize: 13, color: colors.authTextSecondary, lineHeight: 20 },

    section: { paddingHorizontal: 20, paddingTop: 20 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: colors.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12,
    },

    metaCard: {
      backgroundColor: colors.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: colors.authBorder, overflow: 'hidden',
    },
    metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14 },
    metaBorder: { borderBottomWidth: 1, borderBottomColor: colors.authBorder },
    metaLabel: { fontSize: 13, color: colors.authTextSecondary },
    metaValue: { fontSize: 13, fontWeight: '700', color: colors.text },

    imageCard: {
      backgroundColor: colors.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: colors.authBorder, overflow: 'hidden',
    },
    imagePlaceholder: {
      height: 160, alignItems: 'center', justifyContent: 'center', padding: 20,
    },
    imagePlaceholderIcon: { fontSize: 36, marginBottom: 10 },
    imagePlaceholderText: { fontSize: 14, color: colors.authTextSecondary, fontWeight: '600', marginBottom: 4 },
    imagePlaceholderSub: { fontSize: 12, color: colors.authPlaceholder, textAlign: 'center' },

    guidelinesCard: {
      backgroundColor: colors.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: colors.authBorder, overflow: 'hidden',
    },
    guidelineRow: { flexDirection: 'row', alignItems: 'flex-start', padding: 14 },
    guidelineBorder: { borderBottomWidth: 1, borderBottomColor: colors.authBorder },
    guidelineDot: {
      width: 6, height: 6, borderRadius: 3,
      backgroundColor: colors.turquoise, marginRight: 10, marginTop: 5, flexShrink: 0,
    },
    guidelineText: { flex: 1, fontSize: 13, color: colors.authTextSecondary, lineHeight: 20 },

    uploadBtn: {
      backgroundColor: colors.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center',
      shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    uploadBtnText: { fontSize: 16, fontWeight: '700', color: colors.black },
    updateBtn: {
      borderRadius: 14, paddingVertical: 15, alignItems: 'center',
      borderWidth: 1.5, borderColor: colors.authBorder,
    },
    updateBtnText: { fontSize: 15, fontWeight: '600', color: colors.authTextSecondary },
  });
}
