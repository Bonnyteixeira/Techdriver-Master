import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Modal, FlatList, ActivityIndicator } from 'react-native';
import { useTheme, useThemedStyles } from '@shared/theme';
import { createDropdownStyles } from './Dropdown.styles';
import { useHideStatusBarOnVisible } from '@shared/hooks/useHideStatusBarOnVisible';

export interface DropdownOption {
  id: string;
  label: string;
}

interface DropdownProps {
  label?: string;
  title?: string;
  value: string | null;
  options: DropdownOption[];
  onSelect: (id: string) => void;
  placeholder?: string;
  error?: string;
  dark?: boolean;
  disabled?: boolean;
  loading?: boolean;
  // Mostra um campo de busca no topo da lista — útil pra listas longas
  // (ex.: marca/modelo do veículo, vindos da FIPE).
  searchable?: boolean;
}

// Generaliza o PickerModal hoje só dentro de CountryScreen.tsx (que só aceitava
// strings) — mesmo visual, mas com opções { id, label }, usado nas telas
// dinâmicas do wizard de motorista (categoria, marca/modelo, tipo de conta, etc).
export default function Dropdown({
  label, title, value, options, onSelect, placeholder = 'Selecionar', error, dark = false, disabled = false, loading = false, searchable = false,
}: DropdownProps) {
  const { colors, theme } = useTheme();
  const s = useThemedStyles(createDropdownStyles);
  // Gold: telas que usam este Dropdown fora de um ScreenBackground (fundo
  // real claro/creme) teriam texto dourado ilegível — mesmo raciocínio do
  // ScreenBackground.tsx, aplicado aqui direto por segurança (componente
  // reutilizado em dezenas de telas).
  const accentText = theme === 'gold' ? colors.authText : colors.turquoise;
  const [open, setOpen] = useState(false);
  useHideStatusBarOnVisible(open);
  const [query, setQuery] = useState('');

  const selected = options.find((o) => o.id === value) ?? null;
  const labelStyle = dark ? s.labelDark : s.label;
  const triggerStyle = dark ? s.triggerDark : s.trigger;

  const filteredOptions = useMemo(() => {
    if (!searchable || !query.trim()) return options;
    const q = query.trim().toLowerCase();
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query, searchable]);

  const closeModal = () => { setOpen(false); setQuery(''); };

  return (
    <View style={s.container}>
      {label && <Text style={labelStyle}>{label}</Text>}
      <TouchableOpacity
        style={[triggerStyle, error && s.triggerError, disabled && s.triggerDisabled]}
        onPress={() => !disabled && !loading && setOpen(true)}
        activeOpacity={0.8}
        disabled={disabled || loading}
      >
        <Text style={[s.triggerText, !selected && s.triggerPlaceholder]} numberOfLines={1}>
          {selected ? selected.label : placeholder}
        </Text>
        {loading ? <ActivityIndicator size="small" color={colors.turquoise} /> : <Text style={[s.chevron, { color: accentText }]}>{'⌄'}</Text>}
      </TouchableOpacity>
      {error && <Text style={s.errorText}>{error}</Text>}

      <Modal visible={open} transparent animationType="slide" onRequestClose={closeModal}>
        <View style={s.overlay}>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={closeModal} />
          <View style={s.sheet}>
            <View style={s.handle} />
            {title && <Text style={s.sheetTitle}>{title}</Text>}
            {searchable && (
              <View style={s.searchWrap}>
                <TextInput
                  style={s.searchInput}
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Buscar..."
                  placeholderTextColor={colors.authPlaceholder}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
            )}
            <FlatList
              data={filteredOptions}
              keyExtractor={(item) => item.id}
              style={s.list}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={<Text style={s.emptyText}>Nenhuma opção encontrada</Text>}
              renderItem={({ item }) => {
                const active = item.id === value;
                return (
                  <TouchableOpacity
                    style={[s.item, active && s.itemActive]}
                    onPress={() => { onSelect(item.id); closeModal(); }}
                    activeOpacity={0.7}
                  >
                    <Text style={[s.itemText, active && s.itemTextActive, active && { color: accentText }]}>{item.label}</Text>
                    {active && <Text style={[s.check, { color: accentText }]}>{'✓'}</Text>}
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}
