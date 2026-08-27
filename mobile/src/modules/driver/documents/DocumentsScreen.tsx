import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { AlertCircle, CheckCircle2, ChevronRight, Clock3, FileText, RefreshCw, ShieldCheck, TriangleAlert } from 'lucide-react-native';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { ThemeColors, ThemeMode, useTheme } from '@shared/theme';
import { MeuDocumento, MeuDocumentoStatus, vehicleInfoService } from '@modules/driver/services/vehicleInfo.service';
import { Routes } from '@navigation/routes';

type Filter = 'TODOS' | 'APROVADO' | 'PENDENTE' | 'REPROVADO' | 'VENCIDO';
type DisplayStatus = MeuDocumentoStatus | 'VENCIDO';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'TODOS', label: 'Todos' }, { id: 'APROVADO', label: 'Aprovados' },
  { id: 'PENDENTE', label: 'Em análise' }, { id: 'REPROVADO', label: 'Reprovados' }, { id: 'VENCIDO', label: 'Vencidos' },
];
const formatDate = (value: string | null) => value ? new Date(`${value}T12:00:00`).toLocaleDateString('pt-BR') : '—';
const daysUntil = (value: string | null) => value ? Math.ceil((new Date(`${value}T23:59:59`).getTime() - Date.now()) / 86400000) : null;
function statusOf(doc: MeuDocumento): DisplayStatus { const days = daysUntil(doc.validade); return days !== null && days < 0 ? 'VENCIDO' : doc.status; }
function metaFor(status: DisplayStatus, c: ThemeColors, theme: ThemeMode) {
  const pendingTextColor = theme === 'gold' ? c.authText : c.turquoiseText;
  switch (status) {
    case 'APROVADO': return { label: 'Aprovado', color: c.success, textColor: c.success, Icon: CheckCircle2 };
    case 'PENDENTE': return { label: 'Em análise', color: c.turquoiseText, textColor: pendingTextColor, Icon: Clock3 };
    case 'REPROVADO': return { label: 'Reprovado', color: c.error, textColor: c.error, Icon: AlertCircle };
    case 'VENCIDO': return { label: 'Vencido', color: c.error, textColor: c.error, Icon: TriangleAlert };
    default: return { label: 'Pendente', color: c.authTextSecondary, textColor: c.authTextSecondary, Icon: FileText };
  }
}

export default function DocumentsScreen() {
  const navigation = useNavigation<any>(); const { colors, theme } = useTheme(); const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const textColor = theme === 'gold' ? colors.authText : colors.text;
  const [documents, setDocuments] = useState<MeuDocumento[]>([]); const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false); const [failed, setFailed] = useState(false); const [filter, setFilter] = useState<Filter>('TODOS');
  const load = useCallback(async () => { try { setDocuments(await vehicleInfoService.getDocumentos()); setFailed(false); } catch { setFailed(true); } }, []);
  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);
  const refresh = useCallback(async () => { setRefreshing(true); await load(); setRefreshing(false); }, [load]);
  const summary = useMemo(() => {
    const required = documents.filter(d => d.obrigatorio); const statuses = documents.map(statusOf);
    const approved = statuses.filter(s => s === 'APROVADO').length, review = statuses.filter(s => s === 'PENDENTE').length;
    const rejected = statuses.filter(s => s === 'REPROVADO').length, pending = statuses.filter(s => s === 'NAO_ENVIADO').length;
    const expiring = documents.filter(d => { const days = daysUntil(d.validade); return days !== null && days >= 0 && days <= 30; }).length;
    const blocked = required.some(d => ['REPROVADO', 'VENCIDO', 'NAO_ENVIADO'].includes(statusOf(d)));
    return { required: required.length, approved, review, rejected, pending, expiring, blocked };
  }, [documents]);
  const displayed = useMemo(() => documents.filter(doc => { const status = statusOf(doc); return filter === 'TODOS' || status === filter || (filter === 'PENDENTE' && status === 'NAO_ENVIADO'); }), [documents, filter]);
  return <ScreenBackground><SafeAreaView style={s.container}><ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.turquoise} />}>
    <ScreenHeader title="Gerenciar Documentos" subtitle="Mantenha sua documentação sempre regularizada." onBack={() => navigation.goBack()} />
    {loading ? <View style={s.state}><ActivityIndicator color={colors.turquoise} /></View> : failed ? <View style={s.state}><Text style={s.stateTitle}>Não foi possível carregar seus documentos</Text><TouchableOpacity onPress={refresh}><Text style={s.retry}>Tentar novamente</Text></TouchableOpacity></View> : <>
      <View style={[s.general, { borderColor: (summary.blocked ? colors.error : colors.success) + '45' }]}><View style={[s.generalIcon, { backgroundColor: (summary.blocked ? colors.error : colors.success) + '18' }]}><ShieldCheck size={22} color={summary.blocked ? colors.error : colors.success} /></View><View style={{ flex: 1 }}><Text style={s.generalEyebrow}>STATUS DOCUMENTAL</Text><Text style={[s.generalTitle, { color: summary.blocked ? colors.error : colors.success }]}>{summary.blocked ? 'Atenção necessária' : 'Documentação regular'}</Text><Text style={s.generalBody}>{summary.blocked ? 'Existem documentos obrigatórios que precisam da sua ação.' : 'Seus documentos obrigatórios estão em conformidade.'}</Text></View></View>
      <Text style={s.sectionTitle}>Resumo documental</Text><View style={s.metrics}><Metric label="Exigidos" value={summary.required} color={textColor} /><Metric label="Aprovados" value={summary.approved} color={colors.success} /><Metric label="Em análise" value={summary.review} color={theme === 'gold' ? colors.authText : colors.turquoise} /><Metric label="Pendentes" value={summary.pending} color={colors.warning} /><Metric label="Reprovados" value={summary.rejected} color={colors.error} /><Metric label="Vencendo" value={summary.expiring} color={colors.warning} /></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>{FILTERS.map(item => <TouchableOpacity key={item.id} onPress={() => setFilter(item.id)} style={[s.filter, filter === item.id && s.filterActive]}><Text style={[s.filterText, filter === item.id && s.filterTextActive]}>{item.label}</Text></TouchableOpacity>)}</ScrollView>
      <Text style={s.sectionTitle}>Seus documentos</Text>{displayed.length === 0 ? <View style={s.empty}><FileText size={24} color={colors.authTextSecondary} /><Text style={s.emptyText}>Nenhum documento neste filtro.</Text></View> : displayed.map(doc => {
        const status = statusOf(doc), info = metaFor(status, colors, theme), Icon = info.Icon, days = daysUntil(doc.validade); const needsAction = status === 'NAO_ENVIADO' || status === 'REPROVADO' || status === 'VENCIDO';
        return <TouchableOpacity key={doc.tipoDocumentoId} style={s.documentCard} activeOpacity={0.82} onPress={() => navigation.navigate(Routes.DRIVER_DOCUMENT_DETAILS, { document: doc })}><View style={[s.docIcon, { backgroundColor: info.color + '16' }]}><Icon size={21} color={info.color} /></View><View style={s.docContent}><View style={s.docHeading}><Text style={s.docName} numberOfLines={1}>{doc.nome}</Text>{doc.obrigatorio && <Text style={s.required}>Obrigatório</Text>}</View>{!!doc.descricao && <Text style={s.docDescription} numberOfLines={1}>{doc.descricao}</Text>}<View style={s.docFooter}><View style={[s.badge, { backgroundColor: info.color + '14' }]}><Text style={[s.badgeText, { color: info.textColor }]}>{info.label}</Text></View>{doc.validade && <Text style={[s.validity, days !== null && days <= 30 && { color: days < 0 ? colors.error : colors.warning }]}>{days !== null && days >= 0 && days <= 30 ? `Vence em ${days} dias` : `Validade: ${formatDate(doc.validade)}`}</Text>}</View></View><ChevronRight size={19} color={colors.authTextSecondary} />{needsAction && <View style={[s.actionMark, { backgroundColor: info.color }]} />}</TouchableOpacity>;
      })}<View style={s.notice}><RefreshCw size={16} color={colors.turquoise} /><Text style={s.noticeText}>A lista é atualizada conforme as exigências definidas pela sua operação.</Text></View>
    </>}</ScrollView></SafeAreaView></ScreenBackground>;
}

function Metric({ label, value, color }: { label: string; value: number; color: string }) { return <View style={metricStyles.item}><Text style={[metricStyles.value, { color }]}>{value}</Text><Text style={metricStyles.label}>{label}</Text></View>; }
const metricStyles = StyleSheet.create({ item: { width: '33.333%', paddingVertical: 13, alignItems: 'center' }, value: { fontSize: 21, fontWeight: '800' }, label: { fontSize: 10, color: '#84919A', marginTop: 3, fontWeight: '600', textAlign: 'center' } });
function createStyles(c: ThemeColors, theme: ThemeMode) { const textColor = theme === 'gold' ? c.authText : c.text; const accentText = theme === 'gold' ? c.authText : c.turquoiseText; return StyleSheet.create({ container: { flex: 1 }, scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 36 }, state: { minHeight: 260, justifyContent: 'center', alignItems: 'center', gap: 10 }, stateTitle: { color: textColor, fontSize: 15, fontWeight: '700' }, retry: { color: accentText, fontWeight: '700' }, general: { flexDirection: 'row', padding: 16, borderRadius: 18, borderWidth: 1, backgroundColor: c.authSurface + 'C7', gap: 13 }, generalIcon: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' }, generalEyebrow: { fontSize: 10, color: c.authTextSecondary, letterSpacing: .7, fontWeight: '800' }, generalTitle: { marginTop: 2, fontSize: 16, fontWeight: '800' }, generalBody: { fontSize: 12, color: c.authTextSecondary, lineHeight: 17, marginTop: 3 }, sectionTitle: { fontSize: 11, fontWeight: '800', color: c.authTextSecondary, letterSpacing: .85, textTransform: 'uppercase', marginTop: 25, marginBottom: 11 }, metrics: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: 17, backgroundColor: c.authSurface + 'CC', overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: c.authBorder }, filters: { gap: 8, paddingTop: 2, paddingBottom: 1 }, filter: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18, backgroundColor: c.authSurface + 'AB', borderWidth: 1, borderColor: c.authBorder }, filterActive: { backgroundColor: c.turquoise, borderColor: c.turquoise }, filterText: { color: c.authTextSecondary, fontSize: 12, fontWeight: '700' }, filterTextActive: { color: c.black }, documentCard: { minHeight: 91, backgroundColor: c.authSurface + 'CF', borderRadius: 17, padding: 13, marginBottom: 10, flexDirection: 'row', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: c.authBorder, overflow: 'hidden' }, docIcon: { height: 44, width: 44, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginRight: 12 }, docContent: { flex: 1, minWidth: 0 }, docHeading: { flexDirection: 'row', alignItems: 'center', gap: 6 }, docName: { flexShrink: 1, color: textColor, fontSize: 14, fontWeight: '800' }, required: { color: c.authTextSecondary, fontSize: 9, fontWeight: '800', textTransform: 'uppercase' }, docDescription: { color: c.authTextSecondary, fontSize: 11, marginTop: 3 }, docFooter: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }, badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7 }, badgeText: { fontSize: 10, fontWeight: '800' }, validity: { color: c.authTextSecondary, fontSize: 10.5, fontWeight: '600' }, actionMark: { position: 'absolute', width: 3, height: '100%', right: 0, top: 0 }, empty: { minHeight: 130, borderRadius: 17, backgroundColor: c.authSurface + 'A6', alignItems: 'center', justifyContent: 'center', gap: 10 }, emptyText: { fontSize: 13, color: c.authTextSecondary }, notice: { marginTop: 14, flexDirection: 'row', gap: 9, alignItems: 'flex-start', padding: 13, borderRadius: 14, backgroundColor: c.turquoise + '0D' }, noticeText: { flex: 1, color: c.authTextSecondary, fontSize: 11.5, lineHeight: 17 } }); }
