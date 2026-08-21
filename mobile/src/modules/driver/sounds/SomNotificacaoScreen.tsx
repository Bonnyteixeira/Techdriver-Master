import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, PanResponder, LayoutChangeEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Play, Square, Check, Volume2, VolumeX, Vibrate, Info, Bell } from 'lucide-react-native';
import { useTheme, ThemeColors } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP, Card } from '@shared/components';
import ScreenModal from '@shared/components/Modal/Modal';
import { useDriverStore } from '../store/driver.store';
import { NOTIFICATION_SOUNDS, getSoundFile, getSoundEntry, NotificationSound } from './soundLibrary';
import { VIBRATION_MODES, VibrationMode, triggerVibration, stopVibration } from './vibration';
import { notificationPreferencesService } from './notificationPreferences.service';

const VIBRATION_LABELS: Record<VibrationMode, string> = {
  off: 'Desativada',
  short: 'Curta',
  medium: 'Média',
  strong: 'Forte',
};

// Central de Som de Notificação — reconstruída do zero (BR-SOUND-*), no
// mesmo padrão premium de ScreenBackground/ScreenHeader/Card já usado em
// Carteira/Histórico/Notificações/FAQ/SOS/Aparência. Controla só som, volume
// e vibração dos alertas — não mexe em permissões push nem categorias
// (isso é Central de Notificações). Cada alteração salva sozinha (local via
// useDriverStore + AsyncStorage, e no backend via `save()` abaixo) — não há
// botão "Salvar" em lugar nenhum da tela.
export default function SomNotificacaoScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);

  const soundId = useDriverStore((st) => st.notificationSoundId);
  const volume = useDriverStore((st) => st.notificationVolume);
  const vibrationMode = useDriverStore((st) => st.vibrationMode);
  const setNotificationSoundId = useDriverStore((st) => st.setNotificationSoundId);
  const setNotificationVolume = useDriverStore((st) => st.setNotificationVolume);
  const setVibrationMode = useDriverStore((st) => st.setVibrationMode);

  const currentSound = getSoundEntry(soundId);

  // Player de prévia — usado tanto pra ouvir uma linha da galeria quanto
  // pro botão "Testar Som Selecionado" / slider de volume (mesmo player,
  // troca só a source e o volume ao vivo).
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
  const save = (overrides?: Partial<{ notificationSoundId: string; notificationVolume: number; vibrationMode: VibrationMode }>) => {
    notificationPreferencesService
      .updateMyPreferences({
        notificationSoundId: overrides?.notificationSoundId ?? soundId,
        notificationVolume: overrides?.notificationVolume ?? volume,
        vibrationMode: overrides?.vibrationMode ?? vibrationMode,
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
            subtitle="Personalize os alertas sonoros utilizados pelo aplicativo."
            onBack={() => navigation.goBack()}
          />

          {/* ── Card de informação ─────────────────────────────────────── */}
          <View style={s.infoCard}>
            <Info size={15} color={colors.authTextSecondary} />
            <Text style={s.infoText}>
              O som selecionado será utilizado para alertas importantes do aplicativo, incluindo novas oportunidades de corrida.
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
              <Text style={s.currentDescription}>Som atualmente utilizado para alertas de corridas e notificações.</Text>
            </View>
          </View>

          {/* ── Galeria de sons ────────────────────────────────────────── */}
          <Text style={s.sectionLabel}>Galeria de Sons</Text>
          <View style={s.gallery}>
            {NOTIFICATION_SOUNDS.map((sound, i) => {
              const active = sound.id === soundId;
              const playing = isPlaying(sound.id);
              return (
                <TouchableOpacity
                  key={sound.id}
                  style={[s.soundRow, i < NOTIFICATION_SOUNDS.length - 1 && s.soundRowBorder]}
                  activeOpacity={0.75}
                  onPress={() => handleSelect(sound)}
                >
                  <TouchableOpacity
                    style={[s.playBtn, playing && s.playBtnActive]}
                    onPress={() => handleTogglePlay(sound)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    {playing ? <Square size={13} color={colors.black} fill={colors.black} /> : <Play size={13} color={colors.text} fill={colors.text} />}
                  </TouchableOpacity>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[s.soundLabel, active && s.soundLabelActive]}>{sound.label}</Text>
                    <Text style={s.soundDescription}>{sound.description}</Text>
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

          <TouchableOpacity style={s.testButton} activeOpacity={0.85} onPress={handleTestSelected}>
            <Bell size={15} color={colors.black} />
            <Text style={s.testButtonText}>Testar Som Selecionado</Text>
          </TouchableOpacity>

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
                  <Text style={[s.vibrationChipText, active && s.vibrationChipTextActive]}>{VIBRATION_LABELS[mode]}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* ── Volume ─────────────────────────────────────────────────── */}
          <Text style={s.sectionLabel}>Volume do Alerta</Text>
          <Card>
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
          </Card>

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

function createStyles(c: ThemeColors) {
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
      borderRadius: 16, padding: 16,
    },
    currentIconWrap: {
      width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
      backgroundColor: c.turquoise + '22',
    },
    currentName: { fontSize: 15, fontWeight: '700', color: c.text },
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
    soundLabel: { fontSize: 14, fontWeight: '700', color: c.text },
    soundLabelActive: { color: c.turquoise },
    soundDescription: { fontSize: 11, color: c.authTextSecondary, marginTop: 2 },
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
    vibrationChip: {
      flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
      paddingVertical: 12, borderRadius: 12,
      backgroundColor: c.authSurface + 'A0', borderWidth: 1, borderColor: c.authBorder,
    },
    vibrationChipActive: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    vibrationChipText: { fontSize: 11, fontWeight: '700', color: c.authTextSecondary },
    vibrationChipTextActive: { color: c.black },

    volumeHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
    volumeValue: { fontSize: 14, fontWeight: '700', color: c.text },
  });
}
