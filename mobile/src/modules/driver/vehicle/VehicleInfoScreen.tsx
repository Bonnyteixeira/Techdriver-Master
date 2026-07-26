import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';

const VEHICLE = {
  make: 'Honda',
  model: 'Civic',
  year: '2021',
  color: 'Prata',
  plate: 'SJC-4E21',
  category: 'TechConfort',
  fuel: 'Flex',
  seats: 4,
};

const DOCS = [
  { id: '1', label: 'CRLV',               status: 'approved' as const, expires: 'Dez 2025' },
  { id: '2', label: 'Seguro obrigatório',  status: 'approved' as const, expires: 'Mar 2026' },
  { id: '3', label: 'Vistoria TechDriver', status: 'approved' as const, expires: 'Jan 2026' },
  { id: '4', label: 'Licença municipal',   status: 'pending'  as const, expires: '—'        },
];

const STATUS_LABEL = { approved: 'Aprovado', pending: 'Em análise', rejected: 'Reprovado' };

// ─── InfoRow sub-styles ───────────────────────────────────────────────────────
function createIrStyles(c: ThemeColors) {
  return StyleSheet.create({
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 13, paddingHorizontal: 16 },
    border: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    label: { fontSize: 13, color: c.authTextSecondary },
    value: { fontSize: 14, fontWeight: '600', color: c.text },
  });
}

function InfoRow({ label, value, last }: { label: string; value: string; last?: boolean }) {
  const { colors } = useTheme();
  const ir = useMemo(() => createIrStyles(colors), [colors]);
  return (
    <View style={[ir.row, !last && ir.border]}>
      <Text style={ir.label}>{label}</Text>
      <Text style={ir.value}>{value}</Text>
    </View>
  );
}

// ─── Main styles factory ──────────────────────────────────────────────────────
function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    scroll: { paddingBottom: 16 },

    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 20, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
      backgroundColor: c.authSurface,
    },
    backBtn: { padding: 4 },
    backText: { fontSize: 28, color: c.text, lineHeight: 32 },
    headerTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: c.text, textAlign: 'center' },
    editText: { fontSize: 14, color: c.turquoise, fontWeight: '600' },

    vehicleCard: {
      margin: 20, marginBottom: 0,
      backgroundColor: c.authSurface,
      borderRadius: 18, borderWidth: 1, borderColor: c.authBorder,
      padding: 24, alignItems: 'center',
    },
    carIllustration: { width: 140, height: 60, marginBottom: 20, position: 'relative', alignItems: 'center' },
    carCabin: {
      position: 'absolute', top: 0,
      width: 76, height: 26, borderRadius: 8,
      backgroundColor: c.authBorder,
    },
    carBody: {
      position: 'absolute', bottom: 12,
      width: 130, height: 28, borderRadius: 6,
      backgroundColor: c.authSurface,
      borderWidth: 1, borderColor: c.authBorder,
    },
    windshield: {
      position: 'absolute', top: 2, left: '37%',
      width: 26, height: 22, borderRadius: 4,
      backgroundColor: c.turquoise + '30',
      borderWidth: 1, borderColor: c.turquoise + '50',
    },
    wheel: {
      position: 'absolute', bottom: 0,
      width: 20, height: 20, borderRadius: 10,
      backgroundColor: c.authBg,
      borderWidth: 3, borderColor: c.authTextSecondary,
    },

    vehicleName: { fontSize: 20, fontWeight: '800', color: c.text, marginBottom: 4 },
    vehicleColor: { fontSize: 13, color: c.authTextSecondary, marginBottom: 12 },
    plateBadge: {
      backgroundColor: c.authBg,
      borderRadius: 8, borderWidth: 1.5, borderColor: c.authBorder,
      paddingHorizontal: 14, paddingVertical: 5, marginBottom: 14,
    },
    plateText: { fontSize: 15, fontWeight: '800', color: c.text, letterSpacing: 2 },
    statusBadge: {
      flexDirection: 'row', alignItems: 'center',
      borderRadius: 10, borderWidth: 1,
      paddingHorizontal: 12, paddingVertical: 5,
    },
    statusDot: { width: 7, height: 7, borderRadius: 3.5, marginRight: 7 },
    statusText: { fontSize: 12, fontWeight: '700' },

    section: { paddingHorizontal: 20, paddingTop: 24 },
    sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8,
    },
    sectionLink: { fontSize: 13, color: c.turquoise, fontWeight: '600' },

    infoCard: {
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },

    docsCard: {
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    docRow: { flexDirection: 'row', alignItems: 'center', padding: 13 },
    docBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    docDot: { width: 9, height: 9, borderRadius: 4.5, marginRight: 12, flexShrink: 0 },
    docLabel: { fontSize: 13, fontWeight: '600', color: c.text, marginBottom: 2 },
    docExpires: { fontSize: 11, color: c.authPlaceholder },
    docPill: {
      borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3,
    },
    docPillText: { fontSize: 10, fontWeight: '700' },

    actionsCard: {
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    actionRow: { flexDirection: 'row', alignItems: 'center', padding: 14 },
    actionDivider: { height: 1, backgroundColor: c.authBorder, marginHorizontal: 14 },
    actionIcon: {
      width: 40, height: 40, borderRadius: 12,
      borderWidth: 1, alignItems: 'center', justifyContent: 'center',
      marginRight: 12, flexShrink: 0, gap: 4,
    },
    actionIconDot: { width: 14, height: 2, borderRadius: 1, backgroundColor: c.pinOrigin },
    actionLabel: { fontSize: 14, fontWeight: '600', color: c.text, marginBottom: 2 },
    actionSub: { fontSize: 12, color: c.authPlaceholder },
    actionChevron: { fontSize: 20, color: c.authTextSecondary, lineHeight: 24 },
  });
}

export default function VehicleInfoScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);

  const STATUS_COLOR = { approved: colors.success, pending: colors.warning, rejected: colors.error };

  const allApproved = DOCS.every((d) => d.status === 'approved');

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <Text style={s.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Meu Veículo</Text>
        <TouchableOpacity onPress={() => navigation.navigate(Routes.DRIVER_EDIT_VEHICLE)}>
          <Text style={s.editText}>Editar</Text>
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>

        {/* Vehicle card */}
        <View style={s.vehicleCard}>
          <View style={s.carIllustration}>
            {/* Cabin */}
            <View style={s.carCabin} />
            {/* Body */}
            <View style={s.carBody} />
            {/* Wheels */}
            <View style={[s.wheel, { left: '18%' }]} />
            <View style={[s.wheel, { right: '18%' }]} />
            {/* Windshield */}
            <View style={s.windshield} />
          </View>
          <Text style={s.vehicleName}>{VEHICLE.make} {VEHICLE.model} {VEHICLE.year}</Text>
          <Text style={s.vehicleColor}>{VEHICLE.color}</Text>
          <View style={s.plateBadge}>
            <Text style={s.plateText}>{VEHICLE.plate}</Text>
          </View>
          <View style={[s.statusBadge, { borderColor: allApproved ? colors.success + '50' : colors.warning + '50', backgroundColor: allApproved ? colors.success + '12' : colors.warning + '12' }]}>
            <View style={[s.statusDot, { backgroundColor: allApproved ? colors.success : colors.warning }]} />
            <Text style={[s.statusText, { color: allApproved ? colors.success : colors.warning }]}>
              {allApproved ? 'Aprovado para operar' : 'Documentação pendente'}
            </Text>
          </View>
        </View>

        {/* Details */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Dados do veículo</Text>
          <View style={s.infoCard}>
            <InfoRow label="Marca / Modelo" value={`${VEHICLE.make} ${VEHICLE.model}`} />
            <InfoRow label="Ano" value={VEHICLE.year} />
            <InfoRow label="Cor" value={VEHICLE.color} />
            <InfoRow label="Combustível" value={VEHICLE.fuel} />
            <InfoRow label="Capacidade" value={`${VEHICLE.seats} passageiros`} />
            <InfoRow label="Categoria" value={VEHICLE.category} last />
          </View>
        </View>

        {/* Documents */}
        <View style={s.section}>
          <View style={s.sectionHeader}>
            <Text style={s.sectionTitle}>Documentação</Text>
            <TouchableOpacity onPress={() => navigation.navigate(Routes.DRIVER_VEHICLE_DOCUMENTS)}>
              <Text style={s.sectionLink}>Ver tudo</Text>
            </TouchableOpacity>
          </View>
          <View style={s.docsCard}>
            {DOCS.map((d, i) => (
              <View key={d.id} style={[s.docRow, i < DOCS.length - 1 && s.docBorder]}>
                <View style={[s.docDot, { backgroundColor: STATUS_COLOR[d.status] }]} />
                <View style={{ flex: 1 }}>
                  <Text style={s.docLabel}>{d.label}</Text>
                  {d.expires !== '—' && (
                    <Text style={s.docExpires}>Validade: {d.expires}</Text>
                  )}
                </View>
                <View style={[s.docPill, { borderColor: STATUS_COLOR[d.status] + '40' }]}>
                  <Text style={[s.docPillText, { color: STATUS_COLOR[d.status] }]}>
                    {STATUS_LABEL[d.status]}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Actions */}
        <View style={[s.section, { marginBottom: 40 }]}>
          <Text style={s.sectionTitle}>Ações</Text>
          <View style={s.actionsCard}>
            <TouchableOpacity
              style={s.actionRow}
              onPress={() => navigation.navigate(Routes.DRIVER_VEHICLE_PHOTOS)}
              activeOpacity={0.8}
            >
              <View style={[s.actionIcon, { backgroundColor: colors.pinOrigin + '20', borderColor: colors.pinOrigin + '40' }]}>
                <View style={s.actionIconDot} />
                <View style={[s.actionIconDot, { width: 8 }]} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.actionLabel}>Fotos do veículo</Text>
                <Text style={s.actionSub}>Adicionar ou atualizar fotos</Text>
              </View>
              <Text style={s.actionChevron}>›</Text>
            </TouchableOpacity>
            <View style={s.actionDivider} />
            <TouchableOpacity
              style={s.actionRow}
              onPress={() => navigation.navigate(Routes.DRIVER_VEHICLE_DOCUMENTS)}
              activeOpacity={0.8}
            >
              <View style={[s.actionIcon, { backgroundColor: colors.turquoise + '20', borderColor: colors.turquoise + '40' }]}>
                <View style={[s.actionIconDot, { backgroundColor: colors.turquoise }]} />
                <View style={[s.actionIconDot, { backgroundColor: colors.turquoise, width: 12 }]} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.actionLabel}>Documentos</Text>
                <Text style={s.actionSub}>Gerenciar CRLV, seguro e vistoria</Text>
              </View>
              <Text style={s.actionChevron}>›</Text>
            </TouchableOpacity>
          </View>
        </View>

      </ScrollView>
      <DevNavBar
        label="Veículo"
        onPrev={() => navigation.navigate(Routes.DRIVER_HOME)}
        onNext={() => navigation.navigate(Routes.DRIVER_EDIT_VEHICLE)}
      />
    </SafeAreaView>
  );
}
