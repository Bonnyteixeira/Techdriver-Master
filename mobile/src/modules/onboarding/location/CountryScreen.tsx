import React, { useMemo, useState } from 'react';
import {
  View, Image, StyleSheet, Text,
  TouchableOpacity, Modal, FlatList, useWindowDimensions, ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Routes } from '@navigation/routes';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { useAppStore } from '@store/app.store';
import { countries as DIAL_COUNTRIES } from '@shared/constants/countries';
import { brazilianStateName } from '@shared/constants/brazilianStates';
import { useFranchiseLocations } from './useFranchiseLocations';
import { FranchiseLocation } from '../onboarding.types';
import { useHideStatusBarOnVisible } from '@shared/hooks/useHideStatusBarOnVisible';
import { detectarCidadePorGps } from './cityByGps';

function countryName(code: string): string {
  return DIAL_COUNTRIES.find((c) => c.code === code)?.name ?? code;
}

function stateLabel(pais: string, uf: string): string {
  return pais === 'BR' ? brazilianStateName(uf) : uf;
}

type ModalType = 'country' | 'state' | 'city' | null;

function PickerModal({ visible, title, options, selectedValue, onSelect, onClose }: {
  visible: boolean; title: string; options: { value: string; label: string }[];
  selectedValue: string | null; onSelect: (v: string) => void; onClose: () => void;
}) {
  const { colors, theme } = useTheme();
  const mod = useMemo(() => createModStyles(colors, theme), [colors, theme]);
  useHideStatusBarOnVisible(visible);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={mod.overlay}>
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={onClose} />
        <View style={mod.sheet}>
          <View style={mod.handle} />
          <Text style={mod.title}>{title}</Text>
          <FlatList
            data={options}
            keyExtractor={(item) => item.value}
            style={mod.list}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => {
              const active = item.value === selectedValue;
              return (
                <TouchableOpacity
                  style={[mod.item, active && mod.itemActive]}
                  onPress={() => { onSelect(item.value); onClose(); }}
                  activeOpacity={0.7}
                >
                  <Text style={[mod.itemText, active && mod.itemTextActive]}>{item.label}</Text>
                  {active && <Text style={mod.check}>✓</Text>}
                </TouchableOpacity>
              );
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

export default function CountryScreen() {
  const navigation = useNavigation<any>();
  const { width, height } = useWindowDimensions();
  const { theme, assets, colors } = useTheme();
  // Gold: root usa authBg (claro/creme), sem ScreenBackground — texto/link
  // dourado ficam ilegíveis ali (mesmo raciocínio do ScreenBackground.tsx).
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const setLocation = useAppStore((s) => s.setLocation);
  const setTenantId = useAppStore((s) => s.setTenantId);

  const { locations, loading, error } = useFranchiseLocations();

  const [pais, setPais] = useState<string | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [cidade, setCidade] = useState<FranchiseLocation | null>(null);
  const [openModal, setOpenModal] = useState<ModalType>(null);

  // Cada nível só oferece opções que realmente têm franquia ATIVO por baixo —
  // nunca é possível chegar a um estado sem cidade nem a uma cidade sem
  // tenant. Nada aqui é fixo: tudo deriva de `locations`, vindo de
  // GET /public/franchise-locations.
  const paisOptions = useMemo(() => {
    const codes = Array.from(new Set(locations.map((l) => l.pais)));
    return codes.map((code) => ({ value: code, label: countryName(code) })).sort((a, b) => a.label.localeCompare(b.label));
  }, [locations]);

  const estadoOptions = useMemo(() => {
    if (!pais) return [];
    const ufs = Array.from(new Set(locations.filter((l) => l.pais === pais).map((l) => l.estado)));
    return ufs.map((uf) => ({ value: uf, label: stateLabel(pais, uf) })).sort((a, b) => a.label.localeCompare(b.label));
  }, [locations, pais]);

  const cidadeOptions = useMemo(() => {
    if (!pais || !estado) return [];
    return locations
      .filter((l) => l.pais === pais && l.estado === estado)
      .map((l) => ({ value: l.cidade, label: l.cidade }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [locations, pais, estado]);

  const handlePaisSelect = (value: string) => {
    setPais(value);
    setEstado(null);
    setCidade(null);
  };

  const handleEstadoSelect = (value: string) => {
    setEstado(value);
    setCidade(null);
  };

  const handleCidadeSelect = (value: string) => {
    const found = locations.find((l) => l.pais === pais && l.estado === estado && l.cidade === value) ?? null;
    setCidade(found);
  };

  const podeContinuar = !!cidade;

  // COMP-F0-01 — sugere a cidade pelo GPS (só entre as atendidas); o
  // usuário confere e confirma em "Continuar".
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsMsg, setGpsMsg] = useState<string | null>(null);
  const usarGps = async () => {
    setGpsLoading(true);
    setGpsMsg(null);
    const r = await detectarCidadePorGps(locations);
    setGpsLoading(false);
    if (r.status === 'encontrada') {
      setPais(r.location.pais);
      setEstado(r.location.estado);
      setCidade(r.location);
    } else setGpsMsg(r.mensagem);
  };

  const handleContinue = () => {
    if (!cidade) return;
    setLocation({ country: cidade.pais, state: cidade.estado, city: cidade.cidade });
    setTenantId(cidade.tenantId);
    navigation.replace(Routes.PROFILE_SELECTION);
  };

  const semOperacao = !loading && !error && locations.length === 0;

  return (
    <View style={[styles.root, { width, height }]}>
      <Image
        key={theme}
        source={assets.location}
        style={[styles.bg, { width, height }]}
        resizeMode="cover"
      />

      <View style={styles.formOverlay}>
        {loading ? (
          <View style={styles.centerState}>
            <ActivityIndicator color={styles.chevron.color} />
            <Text style={styles.centerStateText}>Carregando operações disponíveis...</Text>
          </View>
        ) : error ? (
          <View style={styles.centerState}>
            <Text style={styles.centerStateText}>{error}</Text>
          </View>
        ) : semOperacao ? (
          <View style={styles.centerState}>
            <Text style={styles.centerStateText}>Ainda não estamos operando nesta região.</Text>
          </View>
        ) : (
          <>
            <Text style={styles.label}>País</Text>
            <TouchableOpacity
              style={styles.input}
              onPress={() => setOpenModal('country')}
              activeOpacity={0.8}
            >
              <Text style={[styles.inputText, !pais && styles.inputTextDisabled]}>
                {pais ? countryName(pais) : 'Selecione o país'}
              </Text>
              <Text style={styles.chevron}>∨</Text>
            </TouchableOpacity>

            <Text style={styles.label}>Estado</Text>
            <TouchableOpacity
              style={[styles.input, !pais && styles.inputDisabled]}
              onPress={() => pais && setOpenModal('state')}
              activeOpacity={0.8}
            >
              <Text style={[styles.inputText, (!pais || !estado) && styles.inputTextDisabled]}>
                {!pais ? 'Selecione o país primeiro' : estado ? stateLabel(pais, estado) : 'Selecione o estado'}
              </Text>
              <Text style={styles.chevron}>∨</Text>
            </TouchableOpacity>

            <Text style={styles.label}>Cidade</Text>
            <TouchableOpacity
              style={[styles.input, !estado && styles.inputDisabled]}
              onPress={() => estado && setOpenModal('city')}
              activeOpacity={0.8}
            >
              <Text style={[styles.inputText, (!estado || !cidade) && styles.inputTextDisabled]}>
                {!estado
                  ? 'Selecione o estado primeiro'
                  : cidadeOptions.length === 0
                  ? 'Nenhuma operação disponível neste estado.'
                  : cidade
                  ? cidade.cidade
                  : 'Selecione a cidade'}
              </Text>
              <Text style={styles.chevron}>∨</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={usarGps} disabled={gpsLoading} activeOpacity={0.7} style={{ alignSelf: 'center', paddingVertical: 8 }}>
              <Text style={[styles.label, { marginBottom: 0 }]}>{gpsLoading ? 'Localizando…' : 'Usar minha localização'}</Text>
            </TouchableOpacity>
            {gpsMsg && <Text style={[styles.label, { textAlign: 'center' }]}>{gpsMsg}</Text>}

            <TouchableOpacity
              style={[styles.btn, !podeContinuar && styles.btnDisabled]}
              onPress={handleContinue}
              activeOpacity={0.85}
              disabled={!podeContinuar}
            >
              <Text style={styles.btnText}>Continuar</Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      <PickerModal
        visible={openModal === 'country'} title="Selecione o País"
        options={paisOptions} selectedValue={pais}
        onSelect={handlePaisSelect} onClose={() => setOpenModal(null)}
      />
      <PickerModal
        visible={openModal === 'state'} title="Selecione o Estado"
        options={estadoOptions} selectedValue={estado}
        onSelect={handleEstadoSelect} onClose={() => setOpenModal(null)}
      />
      <PickerModal
        visible={openModal === 'city'} title="Selecione a Cidade"
        options={cidadeOptions} selectedValue={cidade?.cidade ?? null}
        onSelect={handleCidadeSelect} onClose={() => setOpenModal(null)}
      />

    </View>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    root: { backgroundColor: c.authBg },
    bg: { position: 'absolute', top: 0, left: 0 },

    formOverlay: {
      position: 'absolute',
      bottom: 40,
      left: 28,
      right: 28,
    },

    centerState: {
      alignItems: 'center',
      paddingVertical: 24,
      gap: 12,
    },
    centerStateText: {
      fontSize: 14,
      fontWeight: '600',
      color: c.text,
      textAlign: 'center',
    },

    label: {
      fontSize: 12,
      fontWeight: '700',
      color: c.text,
      letterSpacing: 0.5,
      marginBottom: 6,
      opacity: 0.85,
    },
    input: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'transparent',
      borderBottomWidth: 1.5,
      borderBottomColor: c.turquoise + '80',
      paddingVertical: 10,
      marginBottom: 20,
    },
    inputDisabled: {
      borderBottomColor: c.authBorder,
    },
    inputText: {
      flex: 1,
      fontSize: 15,
      fontWeight: '500',
      color: c.authText,
    },
    inputTextDisabled: {
      color: c.authTextSecondary,
    },
    chevron: {
      fontSize: 16,
      color: accentText,
      fontWeight: '600',
    },
    btn: {
      backgroundColor: c.turquoise,
      borderRadius: 10,
      paddingVertical: 10,
      alignItems: 'center',
      marginTop: 8,
      shadowColor: c.turquoise,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.4,
      shadowRadius: 10,
      elevation: 7,
    },
    btnDisabled: {
      opacity: 0.5,
      shadowOpacity: 0,
      elevation: 0,
    },
    btnText: {
      color: c.black,
      fontSize: 15,
      fontWeight: '700',
      letterSpacing: 0.3,
    },
  });
}

function createModStyles(c: ThemeColors, theme: ThemeMode) {
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    overlay: { flex: 1, backgroundColor: c.overlay },
    sheet: {
      backgroundColor: c.authSurface,
      borderTopLeftRadius: 24, borderTopRightRadius: 24,
      paddingTop: 12, paddingBottom: 40,
      maxHeight: '70%',
      borderTopWidth: 1, borderColor: c.authBorder,
    },
    handle: {
      width: 40, height: 4, borderRadius: 2,
      backgroundColor: c.authBorder, alignSelf: 'center', marginBottom: 16,
    },
    title: { fontSize: 16, fontWeight: '700', color: c.authText, paddingHorizontal: 24, marginBottom: 12 },
    list: { maxHeight: 360 },
    item: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingVertical: 14, paddingHorizontal: 24,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    itemActive: { backgroundColor: c.turquoise + '18' },
    itemText: { fontSize: 15, color: c.authTextSecondary },
    itemTextActive: { color: accentText, fontWeight: '600' },
    check: { color: accentText, fontSize: 16, fontWeight: '700' },
  });
}
