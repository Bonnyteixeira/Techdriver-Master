import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, PanResponder, LayoutChangeEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Play, Square, Check, Volume2, VolumeX, Vibrate, Info, Bell, Star, Repeat } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import ScreenModal from '@shared/components/Modal/Modal';
import { useDriverStore } from '../store/driver.store';
import { NOTIFICATION_SOUNDS, getSoundFile, getSoundEntry, RECOMMENDED_FOR_RIDE_ID, NotificationSound } from './soundLibrary';
import { VIBRATION_MODES, VibrationMode, triggerVibration, stopVibration } from './vibration';
import { REPEAT_MODES, REPEAT_LABELS, RepeatMode } from './repeat';
import { notificationPreferencesService } from './notificationPreferences.service';

const VIBRATION_LABELS: Record<VibrationMode, string> = {
  off: 'Desativada',
  short: 'Curta',
  medium: 'Média',
  strong: 'Forte',
};

// Central de Som de Notificação — reconstruída do zero (BR-SOUND-*), no
// mesmo padrão premium de ScreenBackground/ScreenHeader já usado em
// Carteira/Histórico/Notificações/FAQ/SOS/Aparência. Segunda leva: som geral
// (Toques Disponíveis) e som dedicado de Nova Corrida (BR-SOUND-003) usam a
// mesma galeria/lista, cada um com sua própria seleção — e repetição do
// alerta (BR-SOUND-010). Cada alteração salva sozinha (local via
// useDriverStore + AsyncStorage, e no backend via `save()` abaixo) — não há
// botão "Salvar" em lugar nenhum da tela.
export default function SomNotificacaoScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);

  const soundId = useDriverStore((st) => st.notificationSoundId);
  const volume = useDriverStore((st) => st.notificationVolume);
  const vibrationMode = useDriverStore((st) => st.vibrationMode);
  const newRideSoundId = useDriverStore((st) => st.newRideSoundId);
  const repeatMode = useDriverStore((st) => st.repeatMode);
  const setNotificationSoundId = useDriverStore((st) => st.setNotificationSoundId);
  const setNotificationVolume = useDriverStore((st) => st.setNotificationVolume);
  const setVibrationMode = useDriverStore((st) => st.setVibrationMode);
  const setNewRideSoundId = useDriverStore((st) => st.setNewRideSoundId);
  const setRepeatMode = useDriverStore((st) => st.setRepeatMode);

  const currentSound = getSoundEntry(soundId);
  const currentRideSound = getSoundEntry(newRideSoundId);

  // Player de prévia — compartilhado entre as duas galerias (som geral e Nova
  // Corrida) e o botão "Testar Som Selecionado" / slider de volume (mesmo
  // player, troca só a source e o volume ao vivo) — só uma prévia toca por vez.
  const [previewId, setPreviewId] = useState<string | null>(null);
  const player = useAudioPlayer(previewId ? getSoundFile(previewId) : null);
  const status = useAudioPlayerStatus(player);
  const pendingAutoplay = useRef<string | null>(null);
  const stopPreviewTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [testModalVisible, setTestModalVisible] = useState(false);

  // BR-SOUND-004 — persiste no backend a cada "commit" de mudança (seleção
  // de som, escolha de vibração, soltar o slider) — não a cada tick de
  // arraste, pra não spammar a rede. Local (AsyncStorage) já é instantâneo
  // via useDriverStore/persist, então isto nunca bloqueia a UI nem quebra
  // BR-SOUND-009 (offline): falha aqui é sempre silenciosa.
  const save = (overrides?: Partial<{
    notificationSoundId: string; notificationVolume: number; vibrationMode: VibrationMode;
    newRideSoundId: string; notificationRepeatMode: RepeatMode;
  }>) => {
    notificationPreferencesService
      .updateMyPreferences({
        notificationSoundId: overrides?.notificationSoundId ?? soundId,
        notificationVolume: overrides?.notificationVolume ?? volume,
        vibrationMode: overrides?.vibrationMode ?? vibrationMode,
        newRideSoundId: overrides?.newRideSoundId ?? newRideSoundId,
        notificationRepeatMode: overrides?.notificationRepeatMode ?? repeatMode,
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (previewId && status.isLoaded && pendingAutoplay.current === previewId) {
      pendingAutoplay.current = null;
      player.volume = Math.max(0, Math.min(100, volume)) / 100;
      player.seekTo(0);
      player.play();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewId, status.isLoaded, player]);

  // Volume ao vivo — se um preview já estiver tocando, arrastar o slider
  // muda o volume do som em execução na hora (BR-SOUND preview em tempo real).
  useEffect(() => {
    if (!status.isLoaded) return;
    try {
      player.volume = Math.max(0, Math.min(100, volume)) / 100;
    } catch {
      // player pode já ter sido liberado — ignora.
    }
  }, [volume, status.isLoaded, player]);

  useEffect(() => () => {
    if (stopPreviewTimeout.current) clearTimeout(stopPreviewTimeout.current);
    stopVibration();
  }, []);

  const playPreview = (id: string) => {
    if (stopPreviewTimeout.current) { clearTimeout(stopPreviewTimeout.current); stopPreviewTimeout.current = null; }
    if (previewId === id && status.isLoaded) {
      player.seekTo(0);
      player.play();
      return;
    }
    pendingAutoplay.current = id;
    setPreviewId(id);
  };

  const stopPreview = () => {
    try { player.pause(); player.seekTo(0); } catch { /* já parado/liberado */ }
  };

  const isPlaying = (id: string) => previewId === id && status.playing;

  const handleSelect = (sound: NotificationSound) => {
    setNotificationSoundId(sound.id);
    save({ notificationSoundId: sound.id });
  };

  const handleSelectRideSound = (sound: NotificationSound) => {
    setNewRideSoundId(sound.id);
    save({ newRideSoundId: sound.id });
  };

  const handleTogglePlay = (sound: NotificationSound) => {
    if (isPlaying(sound.id)) stopPreview();
    else playPreview(sound.id);
  };

  const handleTestSelected = () => {
    setTestModalVisible(true);
    playPreview(currentSound.id);
    triggerVibration(vibrationMode);
  };

  const closeTestModal = () => {
    setTestModalVisible(false);
    stopPreview();
    stopVibration();
  };

  const handleSelectVibration = (mode: VibrationMode) => {
    setVibrationMode(mode);
    triggerVibration(mode);
    save({ vibrationMode: mode });
  };

  const handleSelectRepeat = (mode: RepeatMode) => {
    setRepeatMode(mode);
    save({ notificationRepeatMode: mode });
  };

  // Enquanto arrasta o slider, toca uma prévia contínua do som selecionado
  // no volume ao vivo (BR-SOUND preview do volume); some ~900ms depois de
  // soltar, sem precisar de um botão extra.
  const handleVolumeDragStart = () => {
    if (stopPreviewTimeout.current) { clearTimeout(stopPreviewTimeout.current); stopPreviewTimeout.current = null; }
    if (previewId !== currentSound.id || !status.playing) {
      pendingAutoplay.current = currentSound.id;
      setPreviewId(currentSound.id);
    }
  };

  const handleVolumeChange = (next: number) => {
    setNotificationVolume(next);
  };

  const handleVolumeCommit = (next: number) => {
    save({ notificationVolume: next });
    stopPreviewTimeout.current = setTimeout(() => stopPreview(), 900);
  };

  const VolumeIcon = volume === 0 ? VolumeX : Volume2;

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          <ScreenHeader
            title="Som de Notificação"
            subtitle="Escolha como o TechDriver irá avisar você."
            onBack={() => navigation.goBack()}
          />

          {/* ── Card de informação ─────────────────────────────────────── */}
          <View style={s.infoCard}>
            <Info size={15} color={colors.authTextSecondary} />
            <Text style={s.infoText}>
              O som selecionado será utilizado para alertas gerais. Nova Corrida tem um alerta dedicado, mais abaixo.
            </Text>
          </View>

          {/* ── Som atual ──────────────────────────────────────────────── */}
          <Text style={s.sectionLabel}>Som Atual</Text>
          <View style={s.currentCard}>
            <View style={s.currentIconWrap}>
              <Bell size={20} color={colors.turquoise} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.currentName}>{currentSound.label}</Text>
              <Text style={s.currentDescription}>Som atualmente utilizado para os demais alertas do aplicativo.</Text>
            </View>
          </View>

          {/* ── Toques disponíveis ────────────────────────────────────── */}
          <Text style={s.sectionLabel}>Toques Disponíveis</Text>
          <SoundGalleryList
            styles={s}
            colors={colors}
            selectedId={soundId}
            isPlaying={isPlaying}
            onSelect={handleSelect}
            onTogglePlay={handleTogglePlay}
          />

          <TouchableOpacity style={s.testButton} activeOpacity={0.85} onPress={handleTestSelected}>
            <Bell size={15} color={colors.black} />
            <Text style={s.testButtonText}>Testar Som Selecionado</Text>
          </TouchableOpacity>

          {/* ── Som para Nova Corrida (BR-SOUND-003) ───────────────────── */}
          <Text style={s.sectionLabel}>Som para Nova Corrida</Text>
          <View style={s.infoCard}>
            <Star size={15} color={colors.turquoise} />
            <Text style={s.infoText}>
              Este é o alerta mais importante: toca mesmo com o aplicativo em segundo plano ou a tela bloqueada.
            </Text>
          </View>
          <View style={{ height: 10 }} />
          <SoundGalleryList
            styles={s}
            colors={colors}
            selectedId={newRideSoundId}
            isPlaying={isPlaying}
            onSelect={handleSelectRideSound}
            onTogglePlay={handleTogglePlay}
          />
          <View style={s.currentCard}>
            <View style={s.currentIconWrap}>
              <Bell size={20} color={colors.turquoise} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.currentName}>{currentRideSound.label}</Text>
              <Text style={s.currentDescription}>Selecionado para avisar sobre novas corridas.</Text>
            </View>
          </View>

          {/* ── Repetir alerta (BR-SOUND-010) ──────────────────────────── */}
          <Text style={s.sectionLabel}>Repetir Alerta</Text>
          <View style={s.vibrationRow}>
            {REPEAT_MODES.map((mode) => {
              const active = mode === repeatMode;
              return (
                <TouchableOpacity
                  key={mode}
                  style={[s.vibrationChip, active && s.vibrationChipActive]}
                  activeOpacity={0.8}
                  onPress={() => handleSelectRepeat(mode)}
                >
                  <Repeat size={13} color={active ? colors.black : colors.authTextSecondary} />
                  <Text
                    style={[s.vibrationChipText, active && s.vibrationChipTextActive]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                  >
                    {REPEAT_LABELS[mode]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* ── Vibração ───────────────────────────────────────────────── */}
          <Text style={s.sectionLabel}>Vibração</Text>
          <View style={s.vibrationRow}>
            {VIBRATION_MODES.map((mode) => {
              const active = mode === vibrationMode;
              return (
                <TouchableOpacity
                  key={mode}
                  style={[s.vibrationChip, active && s.vibrationChipActive]}
                  activeOpacity={0.8}
                  onPress={() => handleSelectVibration(mode)}
                >
                  <Vibrate size={13} color={active ? colors.black : colors.authTextSecondary} />
                  <Text
                    style={[s.vibrationChipText, active && s.vibrationChipTextActive]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                  >
                    {VIBRATION_LABELS[mode]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* ── Volume ─────────────────────────────────────────────────── */}
          <Text style={s.sectionLabel}>Volume do Alerta</Text>
          <View style={s.volumeHeader}>
            <VolumeIcon size={16} color={colors.turquoise} />
            <Text style={s.volumeValue}>{volume}%</Text>
          </View>
          <VolumeSlider
            value={volume}
            colors={colors}
            onDragStart={handleVolumeDragStart}
            onChange={handleVolumeChange}
            onCommit={handleVolumeCommit}
          />

          <View style={{ height: 24 }} />
        </ScrollView>

        <ScreenModal
          visible={testModalVisible}
          title="Nova solicitação disponível"
          message={`É assim que você será avisado com "${currentSound.label}" quando uma nova corrida estiver disponível.`}
          onClose={closeTestModal}
          cancelLabel="Fechar"
        />
      </SafeAreaView>
    </ScreenBackground>
  );
}

// Lista de toques reutilizada pelas duas galerias (som geral e Nova Corrida)
// — só troca `selectedId`/`onSelect`. Preview (play/pause) é compartilhado
// via `isPlaying`/`onTogglePlay`, vindos do player único da tela.
function SoundGalleryList({
  styles: s, colors, selectedId, isPlaying, onSelect, onTogglePlay,
}: {
  styles: ReturnType<typeof createStyles>;
  colors: ThemeColors;
  selectedId: string;
  isPlaying: (id: string) => boolean;
  onSelect: (sound: NotificationSound) => void;
  onTogglePlay: (sound: NotificationSound) => void;
}) {
  return (
    <View style={s.gallery}>
      {NOTIFICATION_SOUNDS.map((sound, i) => {
        const active = sound.id === selectedId;
        const playing = isPlaying(sound.id);
        const recommended = sound.id === RECOMMENDED_FOR_RIDE_ID;
        return (
          <TouchableOpacity
            key={sound.id}
            style={[s.soundRow, i < NOTIFICATION_SOUNDS.length - 1 && s.soundRowBorder]}
            activeOpacity={0.75}
            onPress={() => onSelect(sound)}
          >
            <TouchableOpacity
              style={[s.playBtn, playing && s.playBtnActive]}
              onPress={() => onTogglePlay(sound)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              {playing ? <Square size={13} color={colors.black} fill={colors.black} /> : <Play size={13} color={colors.text} fill={colors.text} />}
            </TouchableOpacity>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[s.soundLabel, active && s.soundLabelActive]}>{sound.label}</Text>
              <Text style={s.soundDescription}>{sound.description}</Text>
              {recommended && (
                <View style={s.recommendedBadge}>
                  <Star size={9} color={colors.turquoise} fill={colors.turquoise} />
                  <Text style={s.recommendedBadgeText}>Recomendado para Nova Corrida</Text>
                </View>
              )}
            </View>
            {active ? (
              <View style={s.selectedBadge}>
                <Check size={11} color={colors.black} />
                <Text style={s.selectedBadgeText}>Selecionado</Text>
              </View>
            ) : (
              <View style={s.radio} />
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// Slider de volume construído do zero com PanResponder (sem depender de
// nenhuma lib nativa de slider — o projeto evita adicionar dependências
// novas por restrição de espaço em disco na máquina de desenvolvimento
// atual, mesma decisão já registrada em i18n.ts). Recriar o PanResponder a
// cada render (via useMemo com `value`/`trackWidth` nas deps) é proposital:
// evita o closure-stale clássico de capturar `value` só na primeira
// renderização.
function VolumeSlider({
  value, colors, onDragStart, onChange, onCommit,
}: {
  value: number;
  colors: ThemeColors;
  onDragStart: () => void;
  onChange: (v: number) => void;
  onCommit: (v: number) => void;
}) {
  const [trackWidth, setTrackWidth] = useState(0);
  const startValue = useRef(value);

  const panResponder = useMemo(
    () => PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        startValue.current = value;
        onDragStart();
      },
      onPanResponderMove: (_evt, gesture) => {
        if (trackWidth <= 0) return;
        const delta = (gesture.dx / trackWidth) * 100;
        const next = Math.round(Math.max(0, Math.min(100, startValue.current + delta)));
        onChange(next);
      },
      onPanResponderRelease: () => onCommit(value),
      onPanResponderTerminate: () => onCommit(value),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [value, trackWidth],
  );

  const onLayout = (e: LayoutChangeEvent) => setTrackWidth(e.nativeEvent.layout.width);
  const percent = Math.max(0, Math.min(100, value));

  return (
    <View style={sliderStyles.wrap} onLayout={onLayout} {...panResponder.panHandlers}>
      <View style={[sliderStyles.track, { backgroundColor: colors.authBorder }]}>
        <View style={[sliderStyles.fill, { width: `${percent}%`, backgroundColor: colors.turquoise }]} />
      </View>
      <View style={[sliderStyles.thumb, { left: `${percent}%`, backgroundColor: colors.turquoise, borderColor: colors.background }]} />
    </View>
  );
}

const sliderStyles = StyleSheet.create({
  wrap: { height: 32, justifyContent: 'center', paddingHorizontal: 10 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  thumb: {
    position: 'absolute', width: 22, height: 22, borderRadius: 11, borderWidth: 3,
    marginLeft: -11, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 4, elevation: 4,
  },
});

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 16 },

    sectionLabel: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10, marginTop: 18,
    },

    infoCard: {
      flexDirection: 'row', alignItems: 'flex-start', gap: 10,
      backgroundColor: c.authSurface + '70', borderRadius: 14, padding: 14,
    },
    infoText: { flex: 1, fontSize: 12, color: c.authTextSecondary, lineHeight: 17 },

    currentCard: {
      flexDirection: 'row', alignItems: 'center', gap: 14,
      backgroundColor: c.turquoise + '14', borderWidth: 1, borderColor: c.turquoise + '55',
      borderRadius: 16, padding: 16, marginTop: 10,
    },
    currentIconWrap: {
      width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
      backgroundColor: c.turquoise + '22',
    },
    currentName: { fontSize: 15, fontWeight: '700', color: textColor },
    currentDescription: { fontSize: 12, color: c.authTextSecondary, marginTop: 2, lineHeight: 16 },

    gallery: {
      backgroundColor: c.authSurface + 'CC',
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    soundRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12 },
    soundRowBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    playBtn: {
      width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center',
      backgroundColor: c.card, borderWidth: 1, borderColor: c.cardBorder,
    },
    playBtnActive: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    soundLabel: { fontSize: 14, fontWeight: '700', color: textColor },
    soundLabelActive: { color: accentText },
    soundDescription: { fontSize: 11, color: c.authTextSecondary, marginTop: 2 },
    recommendedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5 },
    recommendedBadgeText: { fontSize: 9, fontWeight: '700', color: accentText, textTransform: 'uppercase', letterSpacing: 0.3 },
    radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: c.authBorder },
    selectedBadge: {
      flexDirection: 'row', alignItems: 'center', gap: 4,
      backgroundColor: c.turquoise, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4,
    },
    selectedBadgeText: { fontSize: 9, fontWeight: '800', color: c.black, textTransform: 'uppercase', letterSpacing: 0.3 },

    testButton: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 14, marginTop: 14,
      shadowColor: c.turquoiseDark, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.22, shadowRadius: 10, elevation: 3,
    },
    testButtonText: { fontSize: 14, fontWeight: '700', color: c.black },

    vibrationRow: { flexDirection: 'row', gap: 8 },
    // Empilhado (ícone em cima, texto embaixo) em vez de lado a lado — com 4
    // chips iguais dividindo a largura da tela, "Desativada" não cabia ao
    // lado do ícone e estourava a borda do chip (achado real reportado pelo
    // motorista). Empilhado sobra a largura toda do chip só pro texto.
    vibrationChip: {
      flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4,
      paddingVertical: 10, paddingHorizontal: 4, borderRadius: 12,
      backgroundColor: c.authSurface + 'A0', borderWidth: 1, borderColor: c.authBorder,
    },
    vibrationChipActive: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    vibrationChipText: { fontSize: 10, fontWeight: '700', color: c.authTextSecondary, textAlign: 'center' },
    vibrationChipTextActive: { color: c.black },

    volumeHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
    volumeValue: { fontSize: 14, fontWeight: '700', color: textColor },
  });
}
