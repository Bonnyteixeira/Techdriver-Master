import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, RefreshControl, ActivityIndicator, Modal, Image, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as LucideIcons from 'lucide-react-native';
import { Sparkles, X } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useImagePicker } from '@modules/driver-registration/hooks/useImagePicker';
import {
  vehicleInfoService, MeuVeiculo, MeuServicoPersonalizado, MeuDocumento, MinhaAtividade,
  MeuDocumentoStatus, ServiceType, isDocumentoImagem,
} from '@modules/driver/services/vehicleInfo.service';
import { motoristaService, MotoristaMeDto, MotoristaStatus } from '@modules/driver/services/motorista.service';
import { useHideStatusBarOnVisible } from '@shared/hooks/useHideStatusBarOnVisible';
import { Routes } from '@navigation/routes';

const STATUS_GERAL: Record<MotoristaStatus, { label: string; tone: 'success' | 'info' | 'warning' | 'error' | 'neutral' }> = {
  ATIVO: { label: 'Aprovado', tone: 'success' },
  EM_ANALISE: { label: 'Em análise', tone: 'info' },
  PENDENTE: { label: 'Pendente', tone: 'warning' },
  DOCUMENTACAO_PENDENTE: { label: 'Pendente', tone: 'warning' },
  AGUARDANDO_CORRECAO: { label: 'Pendente', tone: 'warning' },
  REPROVADO: { label: 'Reprovado', tone: 'error' },
  SUSPENSO: { label: 'Bloqueado', tone: 'error' },
  BLOQUEADO: { label: 'Bloqueado', tone: 'error' },
  INATIVO: { label: 'Inativo', tone: 'neutral' },
};

const DOC_STATUS: Record<MeuDocumentoStatus, { label: string; tone: 'success' | 'info' | 'warning' | 'error' | 'neutral' }> = {
  NAO_ENVIADO: { label: 'Não enviado', tone: 'neutral' },
  PENDENTE: { label: 'Em análise', tone: 'info' },
  APROVADO: { label: 'Aprovado', tone: 'success' },
  REPROVADO: { label: 'Reprovado', tone: 'error' },
};

const MODALIDADE_LABEL: Record<ServiceType, string> = {
  PASSENGER: 'Passageiros', MOTOTAXI: 'Mototáxi', DELIVERY: 'Entregas', CORPORATE: 'Corporativo', SCHEDULED: 'Agendadas',
};

const fmtData = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : null);
const fmtDataHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function tone(colors: ThemeColors, t: 'success' | 'info' | 'warning' | 'error' | 'neutral', theme: ThemeMode): string {
  const infoColor = theme === 'gold' ? colors.authText : colors.turquoise;
  return { success: colors.success, info: infoColor, warning: colors.warning, error: colors.error, neutral: colors.authTextSecondary }[t];
}

function resolveIcon(nome: string) {
  return (LucideIcons as unknown as Record<string, typeof Sparkles>)[nome] ?? Sparkles;
}

export default function VehicleInfoScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);

  const [motorista, setMotorista] = useState<MotoristaMeDto | null>(null);
  const [veiculo, setVeiculo] = useState<MeuVeiculo | null>(null);
  const [servicos, setServicos] = useState<MeuServicoPersonalizado[]>([]);
  const [documentos, setDocumentos] = useState<MeuDocumento[]>([]);
  const [atividades, setAtividades] = useState<MinhaAtividade[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [viewer, setViewer] = useState<{ nome: string; uri: string } | null>(null);
  useHideStatusBarOnVisible(!!viewer);
  const [viewerLoadingId, setViewerLoadingId] = useState<string | null>(null);
  const [sendingTipoId, setSendingTipoId] = useState<string | null>(null);

  const { pick } = useImagePicker({ variant: 'document' });

  const load = useCallback(async () => {
    try {
      const [m, v, srv, docs, ativ] = await Promise.all([
        motoristaService.getMe(),
        vehicleInfoService.getVeiculo(),
        vehicleInfoService.getServicosPersonalizados(),
        vehicleInfoService.getDocumentos(),
        vehicleInfoService.getAtividades(1, 30),
      ]);
      setMotorista(m);
      setVeiculo(v);
      setServicos(srv);
      setDocumentos(docs);
      setAtividades(ativ.data);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const abrirDocumento = useCallback(async (doc: MeuDocumento) => {
    if (!doc.documentoId) return;
    setViewerLoadingId(doc.documentoId);
    try {
      const { arquivoBase64 } = await vehicleInfoService.getArquivoDocumento(doc.documentoId);
      if (arquivoBase64) {
        setViewer({ nome: doc.nome, uri: `data:image/jpeg;base64,${arquivoBase64}` });
      } else {
        Alert.alert('Documento indisponível', 'Não foi possível carregar o arquivo agora.');
      }
    } catch {
      Alert.alert('Documento indisponível', 'Não foi possível carregar o arquivo agora.');
    } finally {
      setViewerLoadingId(null);
    }
  }, [setViewer, setViewerLoadingId]);

  const enviarDocumento = useCallback(async (doc: MeuDocumento, source: 'camera' | 'gallery') => {
    const uri = await pick(source);
    if (!uri) return;
    setSendingTipoId(doc.tipoDocumentoId);
    try {
      await vehicleInfoService.enviarDocumento(doc.tipoDocumentoId, uri, `${doc.nome}.jpg`);
      await load();
    } catch (err: any) {
      Alert.alert('Não foi possível enviar', err?.response?.data?.message ?? 'Tente novamente em instantes.');
    } finally {
      setSendingTipoId(null);
    }
  }, [pick, load]);

  const fotosGaleria = useMemo(() => documentos.filter((d) => d.documentoId && isDocumentoImagem(d)), [documentos]);

  const statusGeral = motorista ? STATUS_GERAL[motorista.status] : null;

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView
          contentContainerStyle={s.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.turquoise} />}
        >
          <ScreenHeader
            title="Informações do Veículo"
            subtitle="Visualize, acompanhe e gerencie todas as informações do seu veículo."
            onBack={() => navigation.goBack()}
          />

          {loading ? (
            <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
          ) : failed || !veiculo ? (
            <View style={s.centerBox}>
              <Text style={s.stateTitle}>Não foi possível carregar seu veículo</Text>
              <Text style={s.stateBody}>Puxe a tela para baixo para tentar novamente.</Text>
            </View>
          ) : (
            <>
              {/* Veículo Principal */}
              <Text style={s.vehicleName}>{veiculo.marca} {veiculo.modelo} {veiculo.ano}</Text>
              <View style={s.heroRow}>
                <Text style={s.plateText}>{veiculo.cor} · {veiculo.placa}</Text>
                {statusGeral && (
                  <Text style={[s.statusBadge, { color: tone(colors, statusGeral.tone, theme) }]}>{statusGeral.label}</Text>
                )}
              </View>

              <View style={s.divider} />

              {veiculo.categoria && (
                <View style={s.row}>
                  <Text style={s.rowLabel}>Categoria</Text>
                  <Text style={s.rowValue}>{veiculo.categoria.nome}</Text>
                </View>
              )}
              {veiculo.categoria && (
                <View style={[s.row, s.rowLast]}>
                  <Text style={s.rowLabel}>Modalidade</Text>
                  <Text style={s.rowValue}>{MODALIDADE_LABEL[veiculo.categoria.serviceType]}</Text>
                </View>
              )}
              {!veiculo.categoria && (
                <Text style={[s.stateBody, s.rowLast, { paddingVertical: 12 }]}>Nenhuma categoria vinculada a este veículo ainda.</Text>
              )}

              {/* Serviços Especializados */}
              <Text style={s.sectionLabel}>Serviços especializados</Text>
              {servicos.length === 0 ? (
                <Text style={[s.stateBody, s.sectionSpacer]}>Nenhum serviço especializado habilitado.</Text>
              ) : (
                servicos.map((srv, i) => {
                  const Icon = resolveIcon(srv.icone);
                  return (
                    <View key={srv.id} style={[s.serviceRow, i === servicos.length - 1 && s.rowLast]}>
                      <Icon size={17} color={srv.cor || colors.turquoise} style={{ marginRight: 12 }} />
                      <Text style={s.serviceName}>{srv.nome}</Text>
                    </View>
                  );
                })
              )}

              {/* Galeria */}
              <Text style={s.sectionLabel}>Galeria do veículo</Text>
              {fotosGaleria.length === 0 ? (
                <Text style={[s.stateBody, s.sectionSpacer]}>Nenhuma foto enviada ainda.</Text>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.sectionSpacer} contentContainerStyle={{ gap: 10 }}>
                  {fotosGaleria.map((doc) => (
                    <TouchableOpacity
                      key={doc.tipoDocumentoId}
                      style={s.galleryThumb}
                      onPress={() => abrirDocumento(doc)}
                      activeOpacity={0.75}
                      disabled={viewerLoadingId === doc.documentoId}
                    >
                      {viewerLoadingId === doc.documentoId ? (
                        <ActivityIndicator color={colors.turquoise} />
                      ) : (
                        <LucideIcons.Image size={20} color={colors.authTextSecondary} />
                      )}
                      <Text style={s.galleryLabel} numberOfLines={2}>{doc.nome}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}
              {/* TELA-40 — fotos da galeria do veículo (posições da plataforma) */}
              <TouchableOpacity style={s.photosLink} onPress={() => navigation.navigate(Routes.DRIVER_VEHICLE_PHOTOS)} activeOpacity={0.8}>
                <LucideIcons.Camera size={16} color={colors.turquoise} />
                <Text style={s.photosLinkText}>Fotos do veículo</Text>
                <LucideIcons.ChevronRight size={16} color={colors.authTextSecondary} />
              </TouchableOpacity>

              {/* Documentos */}
              <Text style={s.sectionLabel}>Documentos do veículo</Text>
              {documentos.map((doc, i) => {
                const cfg = DOC_STATUS[doc.status];
                const podeEnviar = doc.status === 'NAO_ENVIADO' || (doc.status === 'REPROVADO' && doc.permitirReenvio) || (doc.status === 'APROVADO' && doc.permitirReenvio);
                const validade = fmtData(doc.validade);
                const enviando = sendingTipoId === doc.tipoDocumentoId;
                return (
                  <View key={doc.tipoDocumentoId} style={[s.docBlock, i === documentos.length - 1 && s.rowLast]}>
                    <View style={s.docLine}>
                      <Text style={s.docName}>{doc.nome}{doc.obrigatorio ? ' *' : ''}</Text>
                      <Text style={[s.docStatus, { color: tone(colors, cfg.tone, theme) }]}>{cfg.label}</Text>
                    </View>
                    {(doc.enviadoEm || validade) && (
                      <Text style={s.docMeta}>
                        {doc.enviadoEm && `Enviado em ${fmtData(doc.enviadoEm)}`}
                        {doc.enviadoEm && validade ? '  ·  ' : ''}
                        {validade && `Validade ${validade}`}
                      </Text>
                    )}
                    {doc.status === 'REPROVADO' && doc.motivoReprovacao && (
                      <Text style={[s.docMeta, { color: colors.error }]}>{doc.motivoReprovacao}</Text>
                    )}
                    <View style={s.docActions}>
                      {doc.documentoId && isDocumentoImagem(doc) && (
                        <TouchableOpacity onPress={() => abrirDocumento(doc)} disabled={viewerLoadingId === doc.documentoId}>
                          <Text style={s.docActionText}>Visualizar</Text>
                        </TouchableOpacity>
                      )}
                      {podeEnviar && (
                        <TouchableOpacity onPress={() => enviarDocumento(doc, 'gallery')} disabled={enviando}>
                          <Text style={[s.docActionText, s.docActionAccent]}>
                            {enviando ? 'Enviando…' : doc.status === 'NAO_ENVIADO' ? 'Enviar' : 'Reenviar'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                );
              })}

              {/* Histórico de Aprovações */}
              <Text style={s.sectionLabel}>Histórico de aprovações</Text>
              {atividades.length === 0 ? (
                <Text style={[s.stateBody, s.sectionSpacer]}>Nenhuma atividade registrada ainda.</Text>
              ) : (
                atividades.map((a, i) => (
                  <View key={a.id} style={[s.historyRow, i === atividades.length - 1 && s.rowLast]}>
                    <Text style={s.historyDesc}>{a.descricao}</Text>
                    <Text style={s.historyDate}>{fmtDataHora(a.data)}</Text>
                  </View>
                ))
              )}
            </>
          )}

          <View style={{ height: 32 }} />
        </ScrollView>
      </SafeAreaView>

      <Modal visible={!!viewer} transparent animationType="fade" onRequestClose={() => setViewer(null)}>
        <View style={s.viewerBackdrop}>
          <TouchableOpacity style={s.viewerClose} onPress={() => setViewer(null)} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <X size={22} color="#fff" />
          </TouchableOpacity>
          {viewer && (
            <>
              <Image source={{ uri: viewer.uri }} style={s.viewerImage} resizeMode="contain" />
              <Text style={s.viewerLabel}>{viewer.nome}</Text>
            </>
          )}
        </View>
      </Modal>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 16 },

    centerBox: { paddingVertical: 60, alignItems: 'center' },
    stateTitle: { fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 6, textAlign: 'center' },
    stateBody: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center' },
    sectionSpacer: { marginBottom: 4 },
    photosLink: {
      flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, marginBottom: 4,
      backgroundColor: c.authSurface + 'CC', borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, padding: 12,
    },
    photosLinkText: { flex: 1, fontSize: 14, fontWeight: '700', color: textColor },

    vehicleName: { fontSize: 20, fontWeight: '800', color: textColor, marginBottom: 6 },
    heroRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
    plateText: { fontSize: 14, color: c.authTextSecondary, letterSpacing: 0.5 },
    statusBadge: { fontSize: 12.5, fontWeight: '700' },

    divider: { height: 1, backgroundColor: c.authBorder, marginVertical: 20 },

    row: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.authBorder,
    },
    rowLast: { borderBottomWidth: 0 },
    rowLabel: { fontSize: 14, color: c.authTextSecondary },
    rowValue: { fontSize: 15, fontWeight: '700', color: textColor },

    sectionLabel: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 26, marginBottom: 12,
    },

    serviceRow: {
      flexDirection: 'row', alignItems: 'center',
      paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.authBorder,
    },
    serviceName: { fontSize: 14, fontWeight: '600', color: textColor },

    galleryThumb: {
      width: 84, height: 84, borderRadius: 12,
      backgroundColor: c.authSurface + '90',
      alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, gap: 6,
    },
    galleryLabel: { fontSize: 10, color: c.authTextSecondary, textAlign: 'center', lineHeight: 13 },

    docBlock: { paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.authBorder, gap: 4 },
    docLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    docName: { flex: 1, fontSize: 14, fontWeight: '600', color: textColor, marginRight: 12 },
    docStatus: { fontSize: 12.5, fontWeight: '700' },
    docMeta: { fontSize: 12, color: c.authTextSecondary },
    docActions: { flexDirection: 'row', gap: 18, marginTop: 4 },
    docActionText: { fontSize: 12.5, fontWeight: '700', color: c.authTextSecondary },
    docActionAccent: { color: accentText },

    historyRow: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.authBorder, gap: 3 },
    historyDesc: { fontSize: 13.5, color: textColor, lineHeight: 19 },
    historyDate: { fontSize: 11.5, color: c.authPlaceholder },

    viewerBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center', padding: 24 },
    viewerClose: { position: 'absolute', top: 56, right: 20, zIndex: 1 },
    viewerImage: { width: '100%', height: '75%', borderRadius: 12 },
    viewerLabel: { color: '#fff', fontSize: 13, fontWeight: '600', marginTop: 16 },
  });
}
