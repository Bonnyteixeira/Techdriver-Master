import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useTheme, spacing, radius, typography, ThemeColors } from '@shared/theme';
import { ScreenBackground, LOGO_SAFE_TOP } from '@shared/components';
import { useDriverStore } from '../store/driver.store';
import { NOTIFICATION_SOUNDS, getSoundFile, NotificationSound } from './soundLibrary';

// Galeria de Sons — o motorista escolhe (e ouve antes de escolher) qual som
// toca quando uma nova oferta de corrida chega (ver useNewOfferChime). Tocar
// numa linha já é a prévia; a seleção salva junto, sem precisar de um botão
// "confirmar" à parte (mesmo raciocínio de picker de toque nativo).
export default function SoundGalleryScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const styles = createStyles(colors);

  const selectedId = useDriverStore((s) => s.notificationSoundId);
  const setNotificationSoundId = useDriverStore((s) => s.setNotificationSoundId);

  const [previewId, setPreviewId] = useState<string | null>(null);
  const player = useAudioPlayer(previewId ? getSoundFile(previewId) : null);
  const status = useAudioPlayerStatus(player);
  const pendingAutoplay = useRef<string | null>(null);

  // useAudioPlayer recarrega de forma assíncrona quando a source muda —
  // dispara o play só depois que o novo áudio termina de carregar, senão
  // play() não tem efeito nenhum (chamado cedo demais).
  useEffect(() => {
    if (previewId && status.isLoaded && pendingAutoplay.current === previewId) {
      pendingAutoplay.current = null;
      player.seekTo(0);
      player.play();
    }
  }, [previewId, status.isLoaded, player]);

  const handlePreviewAndSelect = (sound: NotificationSound) => {
    setNotificationSoundId(sound.id);
    pendingAutoplay.current = sound.id;
    setPreviewId(sound.id);
    // Já carregado (repetindo o mesmo som) — o efeito acima não vai disparar de novo
    // porque status.isLoaded já era true; toca direto aqui.
    if (previewId === sound.id && status.isLoaded) {
      player.seekTo(0);
      player.play();
    }
  };

  const isPlaying = (id: string) => previewId === id && status.playing;

  return (
    <ScreenBackground>
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} activeOpacity={0.8}>
          <Text style={styles.backBtnText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Galeria de Sons</Text>
        <View style={{ width: 40 }} />
      </View>
      <Text style={styles.subtitle}>
        Escolha o som que toca quando uma nova corrida for oferecida. Toque numa opção para ouvir e selecionar.
      </Text>

      <FlatList
        data={NOTIFICATION_SOUNDS}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const active = item.id === selectedId;
          const playing = isPlaying(item.id);
          return (
            <TouchableOpacity
              style={[styles.row, active && styles.rowActive]}
              onPress={() => handlePreviewAndSelect(item)}
              activeOpacity={0.8}
            >
              <View style={[styles.playIcon, playing && styles.playIconActive]}>
                <Text style={[styles.playIconText, playing && styles.playIconTextActive]}>{playing ? '❚❚' : '▶'}</Text>
              </View>
              <Text style={[styles.rowLabel, active && styles.rowLabelActive]}>{item.label}</Text>
              {active && (
                <View style={styles.checkWrap}>
                  <Text style={styles.checkText}>✓</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        }}
      />
    </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1 },
    header: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingHorizontal: spacing.md, paddingBottom: spacing.xs, paddingTop: LOGO_SAFE_TOP,
    },
    backBtn: {
      width: 36, height: 36, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center',
      backgroundColor: c.card, borderWidth: 1, borderColor: c.cardBorder,
    },
    backBtnText: { fontSize: 24, color: c.text, lineHeight: 28 },
    title: { fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.extraBold, color: c.text },
    subtitle: {
      fontSize: typography.fontSize.xs, color: c.textSecondary, paddingHorizontal: spacing.lg,
      marginTop: 2, marginBottom: spacing.sm, lineHeight: typography.lineHeight.xs,
    },
    // Linhas compactas de propósito — as 10 opções da biblioteca precisam
    // caber sem rolagem na maioria dos aparelhos.
    list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: spacing.xs },
    row: {
      flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
      borderWidth: 1.5, borderColor: c.authBorder, borderRadius: radius.md,
      backgroundColor: c.authSurface, paddingHorizontal: spacing.sm + 2, paddingVertical: spacing.xs + 2,
    },
    rowActive: { borderColor: c.turquoise, backgroundColor: c.turquoise + '10' },
    playIcon: {
      width: 28, height: 28, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center',
      backgroundColor: c.card, borderWidth: 1, borderColor: c.cardBorder,
    },
    playIconActive: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    playIconText: { fontSize: 11, color: c.text },
    playIconTextActive: { color: c.black },
    rowLabel: { flex: 1, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semiBold, color: c.text },
    rowLabelActive: { color: c.turquoise, fontWeight: typography.fontWeight.bold },
    checkWrap: {
      width: 20, height: 20, borderRadius: 10, backgroundColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
    },
    checkText: { color: c.black, fontSize: 11, fontWeight: '800' },
  });
}
