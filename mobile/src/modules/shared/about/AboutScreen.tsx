import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator,
  RefreshControl, Linking, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { Routes } from '@navigation/routes';
import { useAuth } from '@core/auth/AuthContext';
import AboutIcon from './components/AboutIcon';
import {
  createAboutService, getAppBuildInfo, AboutPayload, AboutListItem, AboutPolicy,
} from './about.service';

// "Sobre o TechDriver" — apresentação institucional da plataforma,
// compartilhada entre motorista e passageiro (mesmo padrão de consolidação
// já usado em FAQ/SOS/Notificações/Indicação/Idioma, ver
// mobile/src/modules/shared). Nada aqui é texto fixo (BR-ABOUT-001/002/005):
// todo o conteúdo vem de company_profile / company_social_links /
// juridico_documentos (Termos) / tenants (operação), administrados pelo
// Painel Master. A tela só decide COMO exibir — e omite qualquer bloco que a
// operação ainda não preencheu, em vez de mostrar seção vazia ou placeholder
// inventado.
export default function AboutScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const { user } = useAuth();
  const isDriver = user?.role === 'driver';
  const aboutService = useMemo(() => createAboutService(isDriver ? 'motoristas' : 'passengers'), [isDriver]);
  const policyRoute = isDriver ? Routes.DRIVER_ABOUT_POLICY : Routes.PASSENGER_ABOUT_POLICY;

  const [data, setData] = useState<AboutPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  // Versão/build do binário instalado — lidos do próprio app, nunca fixos.
  const build = useMemo(() => getAppBuildInfo(), []);

  const load = useCallback(async () => {
    try {
      setData(await aboutService.load());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [aboutService]);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const openUrl = useCallback(async (url: string) => {
    try {
      const ok = await Linking.canOpenURL(url);
      if (!ok) throw new Error('unsupported');
      await Linking.openURL(url);
    } catch {
      Alert.alert('Não foi possível abrir', 'Nenhum aplicativo disponível para abrir este link.');
    }
  }, []);

  const inst = data?.institucional;
  const contato = data?.contato;

  const contatoRows = useMemo(() => {
    if (!contato) return [];
    const onlyDigits = (v: string) => v.replace(/\D/g, '');
    const rows: { icone: string; label: string; valor: string; url: string }[] = [];
    if (contato.telefone) rows.push({ icone: 'phone', label: 'Telefone', valor: contato.telefone, url: `tel:${onlyDigits(contato.telefone)}` });
    if (contato.whatsapp) rows.push({ icone: 'whatsapp', label: 'WhatsApp', valor: contato.whatsapp, url: `https://wa.me/${onlyDigits(contato.whatsapp)}` });
    if (contato.email) rows.push({ icone: 'mail', label: 'E-mail', valor: contato.email, url: `mailto:${contato.email}` });
    if (contato.website) {
      const site = contato.website.startsWith('http') ? contato.website : `https://${contato.website}`;
      rows.push({ icone: 'globe', label: 'Website', valor: contato.website, url: site });
    }
    return rows;
  }, [contato]);

  if (loading) {
    return (
      <ScreenBackground>
        <SafeAreaView style={s.container}>
          <View style={s.loadingBox}><ActivityIndicator color={colors.turquoise} /></View>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView
          contentContainerStyle={s.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.turquoise} />}
        >
          <ScreenHeader
            title="Sobre o TechDriver"
            subtitle="Conheça a plataforma que conecta tecnologia, mobilidade e oportunidades."
            onBack={() => navigation.goBack()}
          />

          {failed && !data && (
            <View style={s.stateBox}>
              <Text style={s.stateTitle}>Não foi possível carregar</Text>
              <Text style={s.stateBody}>Puxe a tela para baixo para tentar novamente.</Text>
            </View>
          )}

          {/* ─── Bloco institucional ─────────────────────────────────── */}
          {inst?.descricao && (
            <View style={s.heroCard}>
              <Text style={s.heroBrand}>TechDriver</Text>
              <View style={s.heroRule} />
              <Text style={s.heroText}>{inst.descricao}</Text>
            </View>
          )}

          {/* ─── Missão ──────────────────────────────────────────────── */}
          {inst?.missao && (
            <Section title="Nossa Missão" s={s}>
              <View style={s.card}>
                <Text style={s.paragraph}>{inst.missao}</Text>
              </View>
            </Section>
          )}

          {/* ─── Tecnologia e Inovação ───────────────────────────────── */}
          {!!inst?.tecnologiaItens?.length && (
            <Section title="Tecnologia e Inovação" s={s}>
              <FeatureGrid items={inst.tecnologiaItens} s={s} color={colors.turquoise} />
            </Section>
          )}

          {/* ─── Segurança da Plataforma ─────────────────────────────── */}
          {!!inst?.segurancaItens?.length && (
            <Section title="Segurança da Plataforma" s={s}>
              <FeatureGrid items={inst.segurancaItens} s={s} color={colors.turquoise} />
            </Section>
          )}

          {/* ─── Minha Operação (franquia do usuário) ────────────────── */}
          {data?.operacao && (
            <Section title="Minha Operação" s={s}>
              <View style={s.card}>
                <View style={s.opHeader}>
                  <View style={s.opIcon}><AboutIcon name="building" color={colors.turquoise} size={22} /></View>
                  <View style={s.flex}>
                    <Text style={s.opName}>{data.operacao.nome}</Text>
                    {(data.operacao.cidade || data.operacao.estado) && (
                      <Text style={s.opCity}>
                        {[data.operacao.cidade, data.operacao.estado].filter(Boolean).join('/')}
                      </Text>
                    )}
                  </View>
                </View>
                <InfoRow label="Data de adesão" value={formatDate(data.operacao.dataAdesao)} s={s} last />
              </View>
            </Section>
          )}

          {/* ─── Informações do Aplicativo ───────────────────────────── */}
          <Section title="Informações do Aplicativo" s={s}>
            <View style={s.card}>
              <InfoRow label="Versão" value={build.versao} s={s} />
              <InfoRow label="Build" value={build.build} s={s} />
              {data?.versao?.dataLancamento && (
                <InfoRow label="Data da versão" value={formatDate(data.versao.dataLancamento)} s={s} />
              )}
              <InfoRow label="Ambiente" value={formatEnv(build.ambiente)} s={s} last />
            </View>
          </Section>

          {/* ─── Certificações e Conformidade ────────────────────────── */}
          {!!inst?.certificacoes?.length && (
            <Section title="Certificações e Conformidade" s={s}>
              <View style={s.card}>
                {inst.certificacoes.map((item, i) => (
                  <View
                    key={item.titulo}
                    style={[s.certRow, i < inst.certificacoes.length - 1 && s.rowBorder]}
                  >
                    <AboutIcon name={item.icone ?? 'certificate'} color={colors.turquoise} size={20} />
                    <View style={s.certText}>
                      <Text style={s.certTitle}>{item.titulo}</Text>
                      {item.descricao ? <Text style={s.certDesc}>{item.descricao}</Text> : null}
                    </View>
                  </View>
                ))}
              </View>
            </Section>
          )}

          {/* ─── Termos e Políticas ──────────────────────────────────── */}
          {!!data?.politicas?.length && (
            <Section title="Termos e Políticas" s={s}>
              <View style={s.card}>
                {data.politicas.map((p: AboutPolicy, i) => (
                  <TouchableOpacity
                    key={p.id}
                    style={[s.linkRow, i < data.politicas.length - 1 && s.rowBorder]}
                    onPress={() => navigation.navigate(policyRoute, { id: p.id, titulo: p.tipo })}
                    activeOpacity={0.75}
                  >
                    <AboutIcon name="doc" color={colors.turquoise} size={20} />
                    <View style={s.linkText}>
                      <Text style={s.linkLabel}>{p.tipo}</Text>
                      {p.versao ? <Text style={s.linkSub}>Versão {p.versao}</Text> : null}
                    </View>
                    <Text style={s.chevron}>›</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </Section>
          )}

          {/* ─── Contato Institucional ───────────────────────────────── */}
          {contatoRows.length > 0 && (
            <Section title="Contato Institucional" s={s}>
              <View style={s.card}>
                {contatoRows.map((row, i) => (
                  <TouchableOpacity
                    key={row.label}
                    style={[s.linkRow, i < contatoRows.length - 1 && s.rowBorder]}
                    onPress={() => openUrl(row.url)}
                    activeOpacity={0.75}
                  >
                    <AboutIcon name={row.icone} color={colors.turquoise} size={20} />
                    <View style={s.linkText}>
                      <Text style={s.linkLabel}>{row.label}</Text>
                      <Text style={s.linkSub}>{row.valor}</Text>
                    </View>
                    <Text style={s.chevron}>›</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </Section>
          )}

          {/* ─── Redes Sociais ───────────────────────────────────────── */}
          {!!data?.redesSociais?.length && (
            <Section title="Redes Sociais" s={s}>
              <View style={s.socialRow}>
                {data.redesSociais.map((r) => (
                  <TouchableOpacity
                    key={r.rede}
                    style={s.socialBtn}
                    onPress={() => openUrl(r.url)}
                    activeOpacity={0.8}
                    accessibilityLabel={r.rede}
                  >
                    <AboutIcon name={r.rede} color={colors.turquoise} size={22} />
                  </TouchableOpacity>
                ))}
              </View>
            </Section>
          )}

          {/* ─── Licenciamento ───────────────────────────────────────── */}
          {inst?.licenciamentoTexto && (
            <Section title="Licenciamento" s={s}>
              <View style={s.card}>
                <Text style={s.paragraph}>{inst.licenciamentoTexto}</Text>
              </View>
            </Section>
          )}

          {/* ─── Copyright ───────────────────────────────────────────── */}
          <View style={s.footer}>
            <Text style={s.footerBrand}>© TechDriver</Text>
            {inst?.copyrightTexto ? <Text style={s.footerText}>{inst.copyrightTexto}</Text> : null}
          </View>
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

/* ─── Blocos auxiliares ─────────────────────────────────────────────────── */

function Section({ title, children, s }: {
  title: string; children: React.ReactNode; s: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function FeatureGrid({ items, s, color }: {
  items: AboutListItem[]; s: ReturnType<typeof createStyles>; color: string;
}) {
  return (
    <View style={s.grid}>
      {items.map((item) => (
        <View key={item.titulo} style={s.gridItem}>
          <View style={s.gridIcon}>
            <AboutIcon name={item.icone ?? 'info'} color={color} size={20} />
          </View>
          <Text style={s.gridLabel}>{item.titulo}</Text>
        </View>
      ))}
    </View>
  );
}

function InfoRow({ label, value, s, last }: {
  label: string; value: string; s: ReturnType<typeof createStyles>; last?: boolean;
}) {
  return (
    <View style={[s.infoRow, !last && s.rowBorder]}>
      <Text style={s.infoLabel}>{label}</Text>
      <Text style={s.infoValue}>{value}</Text>
    </View>
  );
}

/* ─── Formatação ────────────────────────────────────────────────────────── */

function formatDate(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function formatEnv(env: string): string {
  const map: Record<string, string> = {
    production: 'Produção',
    staging: 'Homologação',
    development: 'Desenvolvimento',
  };
  return map[env] ?? env;
}

/* ─── Estilos ───────────────────────────────────────────────────────────── */

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    flex: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 24 },

    loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    stateBox: { paddingVertical: 40, alignItems: 'center' },
    stateTitle: { fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 6, textAlign: 'center' },
    stateBody: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center', lineHeight: 20 },

    // Card de abertura — sem borda pesada, com um filete turquesa como
    // acento corporativo em vez de moldura de formulário.
    heroCard: {
      backgroundColor: c.authSurface + 'CC',
      borderRadius: 20,
      borderWidth: 1, borderColor: c.authBorder,
      paddingVertical: 24, paddingHorizontal: 20,
      marginBottom: 24,
    },
    heroBrand: { fontSize: 26, fontWeight: '900', color: textColor, letterSpacing: -0.6 },
    heroRule: { width: 44, height: 3, borderRadius: 2, backgroundColor: c.turquoise, marginTop: 12, marginBottom: 14 },
    heroText: { fontSize: 14, color: c.authTextSecondary, lineHeight: 22 },

    section: { marginBottom: 22 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10,
    },

    card: {
      backgroundColor: c.authSurface + 'CC',
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      overflow: 'hidden',
    },
    paragraph: { fontSize: 14, color: c.authTextSecondary, lineHeight: 22, padding: 16 },
    rowBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },

    // Grade 2 colunas: 48% de largura com espaço entre as colunas.
    grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
    gridItem: {
      width: '48.5%',
      backgroundColor: c.authSurface + 'CC',
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      paddingVertical: 16, paddingHorizontal: 12,
      marginBottom: 10,
      alignItems: 'flex-start',
    },
    gridIcon: {
      width: 38, height: 38, borderRadius: 12,
      backgroundColor: c.turquoise + '1A',
      alignItems: 'center', justifyContent: 'center',
      marginBottom: 10,
    },
    gridLabel: { fontSize: 12.5, fontWeight: '600', color: textColor, lineHeight: 18 },

    opHeader: { flexDirection: 'row', alignItems: 'center', padding: 16 },
    opIcon: {
      width: 44, height: 44, borderRadius: 14,
      backgroundColor: c.turquoise + '1A',
      alignItems: 'center', justifyContent: 'center',
      marginRight: 12,
    },
    opName: { fontSize: 16, fontWeight: '800', color: textColor },
    opCity: { fontSize: 13, color: accentText, marginTop: 2 },

    infoRow: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingHorizontal: 16, paddingVertical: 13,
    },
    infoLabel: { fontSize: 13.5, color: c.authTextSecondary },
    infoValue: { fontSize: 13.5, fontWeight: '700', color: textColor },

    certRow: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 16, paddingVertical: 14 },
    certText: { flex: 1, marginLeft: 12 },
    certTitle: { fontSize: 14, fontWeight: '700', color: textColor },
    certDesc: { fontSize: 12.5, color: c.authTextSecondary, lineHeight: 19, marginTop: 3 },

    linkRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
    linkText: { flex: 1, marginLeft: 12 },
    linkLabel: { fontSize: 14, fontWeight: '600', color: textColor },
    linkSub: { fontSize: 12.5, color: accentText, marginTop: 2 },
    chevron: { fontSize: 22, color: c.authTextSecondary, fontWeight: '300', marginLeft: 8 },

    socialRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    socialBtn: {
      width: 52, height: 52, borderRadius: 16,
      backgroundColor: c.authSurface + 'CC',
      borderWidth: 1, borderColor: c.authBorder,
      alignItems: 'center', justifyContent: 'center',
    },

    footer: { alignItems: 'center', paddingTop: 10, paddingBottom: 8, gap: 4 },
    footerBrand: { fontSize: 13, fontWeight: '700', color: textColor },
    footerText: { fontSize: 12, color: c.authPlaceholder, textAlign: 'center' },
  });
}
