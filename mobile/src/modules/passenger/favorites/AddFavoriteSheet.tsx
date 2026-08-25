import React, { useEffect, useRef, useState } from 'react';
import {
  Modal, View, Text, StyleSheet, TouchableOpacity, TextInput, Pressable,
  KeyboardAvoidingView, Platform, ActivityIndicator, ScrollView,
} from 'react-native';
import { Home, Building2, MapPin, Search } from 'lucide-react-native';
import { useTheme, ThemeColors } from '@shared/theme';
import { useHideStatusBarOnVisible } from '@shared/hooks/useHideStatusBarOnVisible';
import { rideRequestService } from '../services/ride-request.service';
import { PlaceSuggestionDto } from '../types/rideRequest.types';
import { PassengerFavoritePlaceDto, FavoritePlaceTipo, FavoriteCategoria, CreateFavoritePlaceInput } from './favorites.types';
import { CATEGORIA_LABEL } from './favoriteMeta';

const AUTOCOMPLETE_DEBOUNCE_MS = 350;

const TIPO_OPTIONS: { tipo: FavoritePlaceTipo; label: string; icon: any }[] = [
  { tipo: 'CASA', label: 'Casa', icon: Home },
  { tipo: 'TRABALHO', label: 'Trabalho', icon: Building2 },
  { tipo: 'OUTRO', label: 'Outro', icon: MapPin },
];

const CATEGORIA_OPTIONS: FavoriteCategoria[] = ['FAMILIA', 'LAZER', 'COMPRAS', 'SAUDE', 'OUTROS'];

function genSessionToken(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

interface Props {
  visible: boolean;
  initial?: PassengerFavoritePlaceDto | null;
  // "Casa"/"Trabalho" somem do botão de adicionar quando já cadastrados
  // (upsert no backend substituiria o existente) — a tela decide isso e só
  // passa quais tipos ainda fazem sentido oferecer.
  tiposDisponiveis: FavoritePlaceTipo[];
  onClose: () => void;
  onSubmit: (input: CreateFavoritePlaceInput) => Promise<void>;
}

// Bottom sheet de cadastro/edição — autocomplete real (Places API New, mesmo
// serviço já usado em Solicitar Corrida), nunca um endereço digitado à mão
// sem coordenadas resolvidas. Editar tipo não é permitido (mesma regra do
// backend — trocar Casa→Trabalho não faz sentido, cria um novo do tipo certo).
export default function AddFavoriteSheet({ visible, initial, tiposDisponiveis, onClose, onSubmit }: Props) {
  const { colors } = useTheme();
  const s = createStyles(colors);
  const isEditing = !!initial;
  useHideStatusBarOnVisible(visible);

  const [tipo, setTipo] = useState<FavoritePlaceTipo>('OUTRO');
  const [label, setLabel] = useState('');
  const [categoria, setCategoria] = useState<FavoriteCategoria>('OUTROS');
  const [observacoes, setObservacoes] = useState('');

  const [addressQuery, setAddressQuery] = useState('');
  const [selectedPlace, setSelectedPlace] = useState<{ address: string; lat: number; lng: number } | null>(null);
  const [suggestions, setSuggestions] = useState<PlaceSuggestionDto[]>([]);
  const [searching, setSearching] = useState(false);
  const [addressFocused, setAddressFocused] = useState(false);
  const sessionTokenRef = useRef(genSessionToken());

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setTipo('OUTRO'); setLabel(''); setCategoria('OUTROS'); setObservacoes('');
    setAddressQuery(''); setSelectedPlace(null); setSuggestions([]); setAddressFocused(false);
    setError(null); setSaving(false);
  };
  const handleClose = () => { if (!saving) { reset(); onClose(); } };

  useEffect(() => {
    if (!visible) return;
    if (initial) {
      setTipo(initial.tipo);
      setLabel(initial.tipo === 'OUTRO' ? initial.label : '');
      setCategoria(initial.categoria ?? 'OUTROS');
      setObservacoes(initial.observacoes ?? '');
      setAddressQuery(initial.address);
      setSelectedPlace({ address: initial.address, lat: initial.lat, lng: initial.lng });
    } else {
      reset();
      if (tiposDisponiveis.length > 0 && !tiposDisponiveis.includes('OUTRO')) setTipo(tiposDisponiveis[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initial]);

  useEffect(() => {
    if (!addressFocused || !addressQuery.trim() || (selectedPlace && addressQuery === selectedPlace.address)) {
      setSuggestions([]);
      return;
    }
    setSearching(true);
    const id = setTimeout(() => {
      rideRequestService.placesAutocomplete(addressQuery, sessionTokenRef.current)
        .then(setSuggestions)
        .catch(() => setSuggestions([]))
        .finally(() => setSearching(false));
    }, AUTOCOMPLETE_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [addressQuery, addressFocused, selectedPlace]);

  const handlePickSuggestion = async (sug: PlaceSuggestionDto) => {
    setSearching(true);
    try {
      const details = await rideRequestService.placeDetails(sug.placeId, sessionTokenRef.current);
      if (details) {
        setSelectedPlace({ address: details.formattedAddress, lat: details.lat, lng: details.lng });
        setAddressQuery(details.formattedAddress);
      }
    } finally {
      setSearching(false);
      setSuggestions([]);
      setAddressFocused(false);
      sessionTokenRef.current = genSessionToken();
    }
  };

  const handleSave = async () => {
    if (saving) return;
    if (tipo === 'OUTRO' && !label.trim()) { setError('Dê um nome para este favorito'); return; }
    if (!selectedPlace) { setError('Selecione um endereço na busca'); return; }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        tipo,
        label: tipo === 'OUTRO' ? label.trim() : undefined,
        address: selectedPlace.address,
        lat: selectedPlace.lat,
        lng: selectedPlace.lng,
        categoria: tipo === 'OUTRO' ? categoria : undefined,
        observacoes: observacoes.trim() || undefined,
      });
      reset();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Não foi possível salvar o favorito. Tente novamente.');
      setSaving(false);
    }
  };

  const tipoOptions = TIPO_OPTIONS.filter((opt) => isEditing ? opt.tipo === tipo : tiposDisponiveis.includes(opt.tipo));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <Pressable style={s.backdrop} onPress={handleClose} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.sheetWrap}>
        <View style={s.sheet}>
          <View style={s.handle} />
          <Text style={s.headerTitle}>{isEditing ? 'Editar favorito' : 'Adicionar Favorito'}</Text>

          <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
            {!isEditing && (
              <>
                <Text style={s.sectionLabel}>Tipo</Text>
                <View style={s.typeGrid}>
                  {tipoOptions.map((opt) => (
                    <TouchableOpacity
                      key={opt.tipo}
                      style={[s.typeBtn, tipo === opt.tipo && { backgroundColor: colors.turquoise }]}
                      onPress={() => setTipo(opt.tipo)}
                      activeOpacity={0.8}
                    >
                      <opt.icon size={14} color={tipo === opt.tipo ? colors.white : colors.authTextSecondary} />
                      <Text style={[s.typeBtnText, tipo === opt.tipo && { color: colors.white, fontWeight: '700' }]}>{opt.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            {tipo === 'OUTRO' && (
              <>
                <Text style={s.sectionLabel}>Nome</Text>
                <TextInput
                  style={s.input}
                  value={label}
                  onChangeText={(v) => { setLabel(v); if (error) setError(null); }}
                  placeholder="Ex.: Academia, Casa da mãe..."
                  placeholderTextColor={colors.authPlaceholder}
                  underlineColorAndroid="transparent"
                />
              </>
            )}

            <Text style={s.sectionLabel}>Endereço</Text>
            <View style={s.addressInputWrap}>
              <Search size={15} color={colors.authPlaceholder} />
              <TextInput
                style={s.addressInput}
                value={addressQuery}
                onChangeText={(v) => { setAddressQuery(v); setSelectedPlace(null); if (error) setError(null); }}
                onFocus={() => setAddressFocused(true)}
                placeholder="Buscar endereço"
                placeholderTextColor={colors.authPlaceholder}
                autoCorrect={false}
                underlineColorAndroid="transparent"
              />
              {searching && <ActivityIndicator size="small" color={colors.turquoise} />}
            </View>
            {suggestions.length > 0 && (
              <View style={s.suggestionsBox}>
                {suggestions.map((sug) => (
                  <TouchableOpacity key={sug.placeId} style={s.suggestionRow} onPress={() => handlePickSuggestion(sug)} activeOpacity={0.7}>
                    <Text style={s.suggestionTitle} numberOfLines={1}>{sug.mainText}</Text>
                    {!!sug.secondaryText && <Text style={s.suggestionSub} numberOfLines={1}>{sug.secondaryText}</Text>}
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {tipo === 'OUTRO' && (
              <>
                <Text style={s.sectionLabel}>Categoria</Text>
                <View style={s.typeGrid}>
                  {CATEGORIA_OPTIONS.map((cat) => (
                    <TouchableOpacity
                      key={cat}
                      style={[s.typeBtn, categoria === cat && { backgroundColor: colors.turquoise }]}
                      onPress={() => setCategoria(cat)}
                      activeOpacity={0.8}
                    >
                      <Text style={[s.typeBtnText, categoria === cat && { color: colors.white, fontWeight: '700' }]}>{CATEGORIA_LABEL[cat]}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            <Text style={s.sectionLabel}>Observações (opcional)</Text>
            <TextInput
              style={[s.input, s.textarea]}
              value={observacoes}
              onChangeText={setObservacoes}
              placeholder="Ex.: Portão azul, tocar interfone 12..."
              placeholderTextColor={colors.authPlaceholder}
              multiline
              textAlignVertical="top"
            />

            {error ? <Text style={s.errorText}>{error}</Text> : null}
          </ScrollView>

          <View style={s.actionsRow}>
            <TouchableOpacity style={s.cancelBtn} onPress={handleClose} activeOpacity={0.8} disabled={saving}>
              <Text style={s.cancelBtnText}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.saveBtn, saving && { opacity: 0.7 }]} onPress={handleSave} activeOpacity={0.85} disabled={saving}>
              {saving ? <ActivityIndicator color={colors.black} /> : <Text style={s.saveBtnText}>{isEditing ? 'Salvar alterações' : 'Salvar favorito'}</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
    sheetWrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
    sheet: {
      backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28,
      paddingHorizontal: 22, paddingTop: 10, paddingBottom: 28,
      shadowColor: '#000', shadowOffset: { width: 0, height: -6 }, shadowOpacity: 0.3, shadowRadius: 20, elevation: 12,
    },
    handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: c.authBorder, alignSelf: 'center', marginBottom: 16 },
    headerTitle: { fontSize: 16, fontWeight: '700', color: c.text, marginBottom: 16 },

    sectionLabel: { fontSize: 11, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10, marginTop: 14 },
    typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    typeBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, backgroundColor: c.authSurface + 'A8' },
    typeBtnText: { fontSize: 12.5, color: c.authTextSecondary, fontWeight: '600' },

    input: {
      height: 50, fontSize: 15, color: c.text, paddingHorizontal: 14, borderRadius: 12,
      backgroundColor: c.authSurface + 'A8',
    },
    textarea: { height: 80, paddingTop: 12 },
    errorText: { fontSize: 11, color: c.error, marginTop: 10 },

    addressInputWrap: {
      flexDirection: 'row', alignItems: 'center', gap: 10,
      height: 50, paddingHorizontal: 14, borderRadius: 12, backgroundColor: c.authSurface + 'A8',
    },
    addressInput: { flex: 1, fontSize: 14, color: c.text, padding: 0 },
    suggestionsBox: { backgroundColor: c.authBg, borderRadius: 12, borderWidth: 1, borderColor: c.authBorder, marginTop: 6, overflow: 'hidden' },
    suggestionRow: { paddingHorizontal: 14, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: c.authBorder },
    suggestionTitle: { fontSize: 13.5, color: c.text, fontWeight: '600' },
    suggestionSub: { fontSize: 11.5, color: c.authTextSecondary, marginTop: 2 },

    actionsRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
    cancelBtn: { flex: 1, paddingVertical: 14, borderRadius: 14, alignItems: 'center', backgroundColor: c.authSurface + 'A8' },
    cancelBtnText: { fontSize: 14, fontWeight: '600', color: c.authTextSecondary },
    saveBtn: { flex: 2, paddingVertical: 14, borderRadius: 14, alignItems: 'center', backgroundColor: c.turquoise },
    saveBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
  });
}
