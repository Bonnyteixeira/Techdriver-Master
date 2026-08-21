import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, TextInput, Image, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import {
  Camera, ImageIcon, Trash2, User, Phone, MapPin, Briefcase, ShieldCheck,
  ChevronRight, Check, Fingerprint, KeyRound, CheckCircle2, Star,
} from 'lucide-react-native';
import { useTheme, ThemeColors } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP, SectionTitle, GradientHairline } from '@shared/components';
import ScreenModal from '@shared/components/Modal/Modal';
import { useAuth } from '@core/auth/AuthContext';
import { authService } from '@core/auth/auth.service';
import { biometrics } from '@core/security/biometrics';
import { maskPhone, maskCEP } from '@shared/utils/masks';
import { motoristaService, DriverProfile, Sexo, UpdateDriverProfilePayload } from '../services/motorista.service';
import { cepService } from './services/cep.service';
import { useDriverStore } from '../store/driver.store';

const SEXO_OPTIONS: { value: Sexo; label: string }[] = [
  { value: 'MASCULINO', label: 'Masculino' },
  { value: 'FEMININO', label: 'Feminino' },
  { value: 'PREFIRO_NAO_INFORMAR', label: 'Prefiro não informar' },
];

const ESTADO_CIVIL_OPTIONS = ['Solteiro(a)', 'Casado(a)', 'Divorciado(a)', 'Viúvo(a)', 'União Estável', 'Prefiro não informar'];

const CATEGORIA_LABEL: Record<string, string> = {
  economico: 'Econômico', executivo: 'Executivo', suv: 'SUV', moto: 'Moto', taxi: 'Táxi',
};

const STATUS_LABEL: Record<string, string> = {
  ATIVO: 'Ativo', PENDENTE: 'Pendente', EM_ANALISE: 'Em análise', SUSPENSO: 'Suspenso',
  BLOQUEADO: 'Bloqueado', REPROVADO: 'Reprovado', INATIVO: 'Inativo', DOCUMENTACAO_PENDENTE: 'Documentação pendente', AGUARDANDO_CORRECAO: 'Aguardando correção',
};

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
}

function fmtBytes(bytes: number): string {
  return bytes > 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${(bytes / 1024).toFixed(0)} KB`;
}

// "Editar Perfil" — Central de Informações Pessoais do motorista. BR-PROF-001:
// carrega tudo do cadastro já existente (motoristaService.getMyProfile) — não
// cria nenhum formulário paralelo. Layout cardless (mesmo padrão de
// Aparência/Segurança/Excluir Conta): tipografia, GradientHairline, ícones
// reais, sem caixas.
export default function EditProfileScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const { biometricEnabled } = useAuth();
  const setDriverProfile = useDriverStore((st) => st.setDriverProfile);
  const driverProfile = useDriverStore((st) => st.driverProfile);

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<DriverProfile | null>(null);
  const original = useRef<DriverProfile | null>(null);

  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoNote, setPhotoNote] = useState<string | null>(null);

  const [sexoPickerOpen, setSexoPickerOpen] = useState(false);
  const [estadoCivilPickerOpen, setEstadoCivilPickerOpen] = useState(false);
  const [cepLoading, setCepLoading] = useState(false);

  const [identityConfirmed, setIdentityConfirmed] = useState(false);
  const [passwordPromptOpen, setPasswordPromptOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [identityBusy, setIdentityBusy] = useState(false);
  const [identityError, setIdentityError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [successVisible, setSuccessVisible] = useState(false);

  useEffect(() => {
    motoristaService.getMyProfile()
      .then((data) => { setProfile(data); original.current = data; })
      .catch(() => Alert.alert('Não foi possível carregar', 'Puxe a tela novamente mais tarde.'))
      .finally(() => setLoading(false));
  }, []);

  const set = <K extends keyof DriverProfile>(key: K) => (value: DriverProfile[K]) => {
    setProfile((p) => (p ? { ...p, [key]: value } : p));
    if (key === 'phone' || key === 'email') setIdentityConfirmed(false);
  };

  const criticalDirty = !!profile && !!original.current && (
    profile.phone !== original.current.phone || profile.email !== original.current.email
  );

  const isDirty = !!profile && !!original.current && (
    profile.name !== original.current.name
    || profile.phone !== original.current.phone
    || profile.phoneSecondary !== original.current.phoneSecondary
    || profile.email !== original.current.email
    || profile.sexo !== original.current.sexo
    || profile.estadoCivil !== original.current.estadoCivil
    || profile.nacionalidade !== original.current.nacionalidade
    || profile.zipCode !== original.current.zipCode
    || profile.address !== original.current.address
    || profile.addressNumber !== original.current.addressNumber
    || profile.addressComplement !== original.current.addressComplement
    || profile.neighborhood !== original.current.neighborhood
    || profile.city !== original.current.city
    || profile.state !== original.current.state
  );

  const canSave = isDirty && !saving && (!criticalDirty || identityConfirmed);

  // ── Foto — aplica na hora (BR-PROF-005), não depende do botão "Salvar" ──
  const applyNewPhoto = async (base64: string) => {
    setPhotoBusy(true);
    setPhotoNote(null);
    try {
      const result = await motoristaService.updateMyPhoto(base64);
      setProfile((p) => (p ? { ...p, profilePhotoUrl: result.profilePhotoUrl, photoUpdatedAt: result.photoUpdatedAt } : p));
      if (original.current) original.current = { ...original.current, profilePhotoUrl: result.profilePhotoUrl, photoUpdatedAt: result.photoUpdatedAt };
      setDriverProfile(driverProfile ? { ...driverProfile, profilePhotoUrl: result.profilePhotoUrl } : driverProfile);
      setPhotoNote(`Atualizada agora · ${fmtBytes(result.sizeBytes)}`);
    } catch {
      Alert.alert('Não foi possível enviar a foto', 'Tente novamente em instantes.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleTakePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permissão necessária', 'Ative o acesso à câmera nas configurações.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.7, base64: true });
    if (!result.canceled && result.assets[0]?.base64) await applyNewPhoto(result.assets[0].base64);
  };

  const handlePickPhoto = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permissão necessária', 'Ative o acesso à galeria nas configurações.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7, base64: true });
    if (!result.canceled && result.assets[0]?.base64) await applyNewPhoto(result.assets[0].base64);
  };

  const handleRemovePhoto = () => {
    Alert.alert('Remover foto', 'Deseja remover sua foto de perfil?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover', style: 'destructive', onPress: async () => {
          setPhotoBusy(true);
          try {
            await motoristaService.deleteMyPhoto();
            setProfile((p) => (p ? { ...p, profilePhotoUrl: null, photoUpdatedAt: null } : p));
            if (original.current) original.current = { ...original.current, profilePhotoUrl: null, photoUpdatedAt: null };
            setDriverProfile(driverProfile ? { ...driverProfile, profilePhotoUrl: null } : driverProfile);
            setPhotoNote(null);
          } catch {
            Alert.alert('Não foi possível remover', 'Tente novamente em instantes.');
          } finally {
            setPhotoBusy(false);
          }
        },
      },
    ]);
  };

  // ── Confirmação de Segurança (BR-PROF-006) — biometria já existente, senha como fallback ──
  const handleConfirmIdentity = async () => {
    setIdentityError(null);
    if (biometricEnabled) {
      setIdentityBusy(true);
      try {
        const ok = await biometrics.authenticate('Confirme sua identidade para continuar');
        if (ok) setIdentityConfirmed(true);
        else setIdentityError('Não foi possível confirmar sua identidade.');
      } finally {
        setIdentityBusy(false);
      }
    } else {
      setPassword('');
      setPasswordPromptOpen(true);
    }
  };

  const handleConfirmPassword = async () => {
    if (!password) return;
    setIdentityBusy(true);
    setIdentityError(null);
    try {
      const ok = await authService.verifyPassword(password);
      if (ok) { setIdentityConfirmed(true); setPasswordPromptOpen(false); } else setIdentityError('Senha incorreta.');
    } catch {
      setIdentityError('Não foi possível confirmar. Tente novamente.');
    } finally {
      setIdentityBusy(false);
    }
  };

  // ── CEP — autopreenchimento (ViaCEP) ──
  const handleCepChange = async (value: string) => {
    const masked = maskCEP(value);
    set('zipCode')(masked);
    if (masked.replace(/\D/g, '').length !== 8) return;
    setCepLoading(true);
    const result = await cepService.lookup(masked);
    setCepLoading(false);
    if (result) {
      setProfile((p) => (p ? {
        ...p, address: result.logradouro || p.address, neighborhood: result.bairro || p.neighborhood,
        city: result.cidade || p.city, state: result.estado || p.state,
      } : p));
    }
  };

  // ── Salvar ──
  const handleSave = async () => {
    if (!canSave || !profile || !original.current) return;
    setSaving(true);
    setSaveError(null);
    const o = original.current;
    const payload: UpdateDriverProfilePayload = {};
    (['name', 'phone', 'phoneSecondary', 'email', 'sexo', 'estadoCivil', 'nacionalidade', 'zipCode', 'address', 'addressNumber', 'addressComplement', 'neighborhood', 'city', 'state'] as const)
      .forEach((key) => { if (profile[key] !== o[key]) (payload as any)[key] = profile[key] ?? ''; });

    try {
      const updated = await motoristaService.updateMyProfile(payload);
      setProfile(updated);
      original.current = updated;
      setIdentityConfirmed(false);
      if (payload.name) setDriverProfile(driverProfile ? { ...driverProfile, name: updated.name } : driverProfile);
      setSuccessVisible(true);
      setTimeout(() => setSuccessVisible(false), 3000);
    } catch (err: any) {
      setSaveError(err?.response?.data?.message ?? 'Não foi possível salvar suas alterações. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !profile) {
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
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <ScreenHeader title="Editar Perfil" subtitle="Mantenha suas informações sempre atualizadas." onBack={() => navigation.goBack()} />

          {/* ── Foto de perfil ──────────────────────────────────────────── */}
          <View style={s.photoSection}>
            <View style={s.avatarWrap}>
              {profile.profilePhotoUrl ? (
                <Image source={{ uri: profile.profilePhotoUrl }} style={s.avatarImg} />
              ) : (
                <View style={s.avatarFallback}><Text style={s.avatarFallbackText}>{profile.name[0]?.toUpperCase() ?? '?'}</Text></View>
              )}
              {photoBusy && <View style={s.avatarOverlay}><ActivityIndicator color={colors.turquoise} /></View>}
            </View>
            <Text style={s.photoCaption}>
              {photoNote ?? (profile.photoUpdatedAt ? `Última atualização: ${fmtDate(profile.photoUpdatedAt)}` : 'Nenhuma foto enviada ainda')}
            </Text>
            <View style={s.photoActionsRow}>
              <TouchableOpacity style={s.photoAction} activeOpacity={0.75} onPress={handleTakePhoto} disabled={photoBusy}>
                <Camera size={16} color={colors.turquoise} />
                <Text style={s.photoActionText}>Tirar Foto</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.photoAction} activeOpacity={0.75} onPress={handlePickPhoto} disabled={photoBusy}>
                <ImageIcon size={16} color={colors.turquoise} />
                <Text style={s.photoActionText}>Galeria</Text>
              </TouchableOpacity>
              {profile.profilePhotoUrl && (
                <TouchableOpacity style={s.photoAction} activeOpacity={0.75} onPress={handleRemovePhoto} disabled={photoBusy}>
                  <Trash2 size={16} color={colors.error} />
                  <Text style={[s.photoActionText, { color: colors.error }]}>Remover</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          <GradientHairline />

          {/* ── Informações Pessoais ─────────────────────────────────────── */}
          <SectionTitle icon={User} label="Informações Pessoais" />
          <Field label="Nome Completo" value={profile.name} onChangeText={set('name')} colors={colors} />
          <Field label="CPF" value={profile.cpf} editable={false} colors={colors} />
          <Field label="Data de Nascimento" value={fmtDate(profile.birthDate)} editable={false} colors={colors} />
          <SelectField
            label="Sexo"
            value={SEXO_OPTIONS.find((o) => o.value === profile.sexo)?.label ?? null}
            onPress={() => setSexoPickerOpen(true)}
            colors={colors}
          />
          <SelectField
            label="Estado Civil"
            value={profile.estadoCivil}
            onPress={() => setEstadoCivilPickerOpen(true)}
            colors={colors}
          />
          <Field label="Nacionalidade" value={profile.nacionalidade ?? ''} onChangeText={set('nacionalidade')} colors={colors} />

          <GradientHairline />

          {/* ── Informações de Contato ───────────────────────────────────── */}
          <SectionTitle icon={Phone} label="Informações de Contato" />
          <Field label="Telefone Principal" value={profile.phone ?? ''} onChangeText={(v) => set('phone')(maskPhone(v))} keyboardType="phone-pad" colors={colors} />
          <Field label="Telefone Secundário" value={profile.phoneSecondary ?? ''} onChangeText={(v) => set('phoneSecondary')(maskPhone(v))} keyboardType="phone-pad" colors={colors} />
          <Field label="E-mail" value={profile.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" colors={colors} />

          <GradientHairline />

          {/* ── Endereço ─────────────────────────────────────────────────── */}
          <SectionTitle icon={MapPin} label="Endereço" />
          <Field label="CEP" value={profile.zipCode ?? ''} onChangeText={handleCepChange} keyboardType="numeric" colors={colors} loading={cepLoading} />
          <Field label="Logradouro" value={profile.address ?? ''} onChangeText={set('address')} colors={colors} />
          <View style={{ flexDirection: 'row', gap: 14 }}>
            <View style={{ flex: 1 }}><Field label="Número" value={profile.addressNumber ?? ''} onChangeText={set('addressNumber')} keyboardType="numeric" colors={colors} /></View>
            <View style={{ flex: 2 }}><Field label="Complemento" value={profile.addressComplement ?? ''} onChangeText={set('addressComplement')} colors={colors} /></View>
          </View>
          <Field label="Bairro" value={profile.neighborhood ?? ''} onChangeText={set('neighborhood')} colors={colors} />
          <View style={{ flexDirection: 'row', gap: 14 }}>
            <View style={{ flex: 2 }}><Field label="Cidade" value={profile.city ?? ''} onChangeText={set('city')} colors={colors} /></View>
            <View style={{ flex: 1 }}><Field label="Estado" value={profile.state ?? ''} onChangeText={(v) => set('state')(v.toUpperCase().slice(0, 2))} autoCapitalize="characters" colors={colors} /></View>
          </View>

          <GradientHairline />

          {/* ── Informações Profissionais (somente leitura) ──────────────── */}
          <SectionTitle icon={Briefcase} label="Informações Profissionais" />
          <View style={{ gap: 12 }}>
            <ReadRow label="Categoria atual" value={profile.categoriasAtivas.map((c) => CATEGORIA_LABEL[c] ?? c).join(', ') || '—'} colors={colors} />
            <ReadRow label="Modalidade" value={profile.modalidade ?? '—'} colors={colors} />
            <ReadRow label="Data de cadastro" value={fmtDate(profile.createdAt)} colors={colors} />
            <ReadRow label="Status da conta" value={STATUS_LABEL[profile.status] ?? profile.status} colors={colors} />
            <View style={s.checkRow}>
              <Text style={s.checkLabel}>Avaliação média</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Star size={13} color={colors.starGold} fill={colors.starGold} />
                <Text style={s.checkValue}>{Number(profile.rating ?? 0).toFixed(1)}</Text>
              </View>
            </View>
          </View>

          {criticalDirty && (
            <>
              <GradientHairline />
              <SectionTitle icon={ShieldCheck} label="Validação de Alterações" />
              <Text style={s.confirmDesc}>Você alterou telefone ou e-mail. Por segurança, confirme sua identidade antes de salvar.</Text>
              <TouchableOpacity
                style={[s.identityBtn, identityConfirmed && s.identityBtnDone]}
                activeOpacity={0.85}
                onPress={handleConfirmIdentity}
                disabled={identityBusy || identityConfirmed}
              >
                {identityBusy ? <ActivityIndicator color={colors.turquoise} /> : identityConfirmed ? (
                  <><Check size={16} color={colors.turquoise} /><Text style={[s.identityBtnText, { color: colors.turquoise }]}>Identidade confirmada</Text></>
                ) : biometricEnabled ? (
                  <><Fingerprint size={16} color={colors.text} /><Text style={s.identityBtnText}>Confirmar com Biometria</Text></>
                ) : (
                  <><KeyRound size={16} color={colors.text} /><Text style={s.identityBtnText}>Confirmar com Senha</Text></>
                )}
              </TouchableOpacity>
              {identityError && <Text style={s.errorText}>{identityError}</Text>}
            </>
          )}

          {successVisible && (
            <View style={s.successBanner}>
              <CheckCircle2 size={16} color={colors.success} />
              <Text style={s.successText}>Perfil atualizado com sucesso.</Text>
            </View>
          )}
          {saveError && <Text style={[s.errorText, { textAlign: 'center', marginTop: 14 }]}>{saveError}</Text>}

          <TouchableOpacity style={[s.saveBtn, !canSave && s.saveBtnDisabled]} activeOpacity={0.85} onPress={handleSave} disabled={!canSave}>
            {saving ? <ActivityIndicator color={colors.black} /> : <Text style={s.saveBtnText}>Salvar Alterações</Text>}
          </TouchableOpacity>

          <View style={{ height: 24 }} />
        </ScrollView>

        <ScreenModal visible={sexoPickerOpen} title="Sexo" onClose={() => setSexoPickerOpen(false)}>
          <View style={{ marginBottom: 4 }}>
            {SEXO_OPTIONS.map((opt) => (
              <TouchableOpacity key={opt.value} style={s.pickerOption} activeOpacity={0.75} onPress={() => { set('sexo')(opt.value); setSexoPickerOpen(false); }}>
                <Text style={s.pickerOptionText}>{opt.label}</Text>
                {opt.value === profile.sexo && <Check size={16} color={colors.turquoise} />}
              </TouchableOpacity>
            ))}
          </View>
        </ScreenModal>

        <ScreenModal visible={estadoCivilPickerOpen} title="Estado Civil" onClose={() => setEstadoCivilPickerOpen(false)}>
          <View style={{ marginBottom: 4 }}>
            {ESTADO_CIVIL_OPTIONS.map((opt) => (
              <TouchableOpacity key={opt} style={s.pickerOption} activeOpacity={0.75} onPress={() => { set('estadoCivil')(opt); setEstadoCivilPickerOpen(false); }}>
                <Text style={s.pickerOptionText}>{opt}</Text>
                {opt === profile.estadoCivil && <Check size={16} color={colors.turquoise} />}
              </TouchableOpacity>
            ))}
          </View>
        </ScreenModal>

        <ScreenModal
          visible={passwordPromptOpen}
          title="Confirmação de Segurança"
          message="Digite sua senha atual para confirmar sua identidade."
          onClose={() => setPasswordPromptOpen(false)}
          onConfirm={handleConfirmPassword}
          confirmLabel="Confirmar"
          cancelLabel="Cancelar"
        >
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="Senha"
            placeholderTextColor={colors.authPlaceholder}
            editable={!identityBusy}
            style={[s.passwordInput, { borderColor: colors.authBorder, color: colors.text, backgroundColor: colors.authBg }]}
          />
          {identityError && <Text style={s.errorText}>{identityError}</Text>}
          {identityBusy && <ActivityIndicator color={colors.turquoise} style={{ marginTop: 8 }} />}
        </ScreenModal>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function Field({ label, value, onChangeText, editable = true, keyboardType, autoCapitalize, colors, loading }: {
  label: string; value: string; onChangeText?: (v: string) => void; editable?: boolean;
  keyboardType?: any; autoCapitalize?: any; colors: ThemeColors; loading?: boolean;
}) {
  const s = fieldStyles;
  return (
    <View style={s.field}>
      <Text style={[s.label, { color: colors.authTextSecondary }]}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          editable={editable && !!onChangeText}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          style={[
            s.input,
            { color: editable ? colors.text : colors.authTextSecondary, borderBottomColor: colors.authBorder, flex: 1 },
          ]}
        />
        {loading && <ActivityIndicator size="small" color={colors.turquoise} />}
      </View>
    </View>
  );
}

function SelectField({ label, value, onPress, colors }: { label: string; value: string | null; onPress: () => void; colors: ThemeColors }) {
  const s = fieldStyles;
  return (
    <TouchableOpacity style={s.field} activeOpacity={0.75} onPress={onPress}>
      <Text style={[s.label, { color: colors.authTextSecondary }]}>{label}</Text>
      <View style={[s.selectRow, { borderBottomColor: colors.authBorder }]}>
        <Text style={[s.input, { color: value ? colors.text : colors.authPlaceholder, flex: 1, borderBottomWidth: 0 }]}>
          {value ?? 'Selecionar'}
        </Text>
        <ChevronRight size={16} color={colors.authTextSecondary} />
      </View>
    </TouchableOpacity>
  );
}

function ReadRow({ label, value, colors }: { label: string; value: string; colors: ThemeColors }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Text style={{ flex: 1, fontSize: 13, color: colors.authTextSecondary }}>{label}</Text>
      <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.text }}>{value}</Text>
    </View>
  );
}

const fieldStyles = StyleSheet.create({
  field: { marginBottom: 18 },
  label: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8 },
  input: { fontSize: 14.5, paddingVertical: 8, borderBottomWidth: 1 },
  selectRow: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, paddingVertical: 8 },
});

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 16 },
    loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },

    photoSection: { alignItems: 'center' },
    avatarWrap: { width: 104, height: 104, borderRadius: 52, overflow: 'hidden' },
    avatarImg: { width: 104, height: 104, borderRadius: 52 },
    avatarFallback: {
      width: 104, height: 104, borderRadius: 52, backgroundColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.35, shadowRadius: 14, elevation: 6,
    },
    avatarFallbackText: { fontSize: 40, fontWeight: '800', color: c.black },
    avatarOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: '#00000066', alignItems: 'center', justifyContent: 'center' },
    photoCaption: { fontSize: 11.5, color: c.authTextSecondary, marginTop: 12 },
    photoActionsRow: { flexDirection: 'row', gap: 22, marginTop: 16 },
    photoAction: { alignItems: 'center', gap: 6 },
    photoActionText: { fontSize: 11.5, fontWeight: '700', color: c.turquoise },

    checkRow: { flexDirection: 'row', alignItems: 'center' },
    checkLabel: { flex: 1, fontSize: 13, color: c.authTextSecondary },
    checkValue: { fontSize: 13.5, fontWeight: '700', color: c.text },

    confirmDesc: { fontSize: 12.5, color: c.authTextSecondary, lineHeight: 18, marginBottom: 14 },
    identityBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9,
      borderWidth: 1, borderColor: c.authBorder, borderRadius: 14, paddingVertical: 14,
    },
    identityBtnDone: { borderColor: c.turquoise },
    identityBtnText: { fontSize: 14, fontWeight: '700', color: c.text },
    errorText: { fontSize: 12, color: c.error, marginTop: 8 },

    successBanner: {
      flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center',
      marginTop: 18, backgroundColor: c.success + '14', borderRadius: 12, paddingVertical: 12,
    },
    successText: { fontSize: 13, fontWeight: '700', color: c.success },

    saveBtn: {
      marginTop: 22, backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 16, alignItems: 'center',
      shadowColor: c.turquoiseDark, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.22, shadowRadius: 10, elevation: 3,
    },
    saveBtnDisabled: { opacity: 0.35 },
    saveBtnText: { fontSize: 15, fontWeight: '700', color: c.black },

    pickerOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: c.authBorder },
    pickerOptionText: { fontSize: 14.5, color: c.text, fontWeight: '600' },

    passwordInput: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, marginBottom: 4 },
  });
}
