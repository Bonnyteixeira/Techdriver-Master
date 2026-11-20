import React from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity, ActivityIndicator } from 'react-native';
import { MapPin, Star, User, Briefcase, Car, CreditCard, Banknote, Wallet } from 'lucide-react-native';
import { RideRequestPalette } from './rideRequestPaleta';

// Peças visuais da tela Solicitar Corrida (referências em
// assets/themes/*/Tela-Solicitação-corrida-*.jpeg). Só apresentação — os
// dados (categorias, fotos, preços, serviços) chegam prontos do Painel.

/* ─── Logo horizontal: pin com volante + "TechDriver" ─────────────────── */
export function LogoHorizontal({ p }: { p: RideRequestPalette }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ alignItems: 'center', marginRight: 8 }}>
          <View style={[lg.pin, { borderColor: p.logoIcone }]}>
            <View style={[lg.volante, { borderColor: p.logoIcone }]}>
              <View style={[lg.cubo, { backgroundColor: p.logoIcone }]} />
              <View style={[lg.raioV, { backgroundColor: p.logoIcone }]} />
              <View style={[lg.raioE, { backgroundColor: p.logoIcone }]} />
              <View style={[lg.raioD, { backgroundColor: p.logoIcone }]} />
            </View>
          </View>
          <View style={[lg.ponta, { borderTopColor: p.logoIcone }]} />
        </View>
        <Text style={[lg.nome, { color: p.logoTech }]}>Tech</Text>
        <Text style={[lg.nome, { color: p.logoDriver }]}>Driver</Text>
      </View>
      {p.slogan ? <Text style={[lg.slogan, { color: p.logoTech }]}>{p.slogan}</Text> : null}
    </View>
  );
}

const lg = StyleSheet.create({
  pin: { width: 30, height: 30, borderRadius: 15, borderWidth: 2.2, alignItems: 'center', justifyContent: 'center' },
  volante: { width: 17, height: 17, borderRadius: 8.5, borderWidth: 1.8, alignItems: 'center', justifyContent: 'center' },
  cubo: { width: 4, height: 4, borderRadius: 2 },
  raioV: { position: 'absolute', bottom: 0, width: 1.8, height: 6 },
  raioE: { position: 'absolute', left: 0, width: 5, height: 1.8 },
  raioD: { position: 'absolute', right: 0, width: 5, height: 1.8 },
  ponta: {
    width: 0, height: 0, marginTop: -2,
    borderLeftWidth: 7, borderRightWidth: 7, borderTopWidth: 9,
    borderLeftColor: 'transparent', borderRightColor: 'transparent',
  },
  nome: { fontSize: 26, fontWeight: '800', letterSpacing: -0.6 },
  slogan: { fontSize: 8.5, fontWeight: '700', fontStyle: 'italic', letterSpacing: 2, marginTop: -2, marginLeft: 36 },
});

/* ─── Ícone de forma de pagamento (Pix desenhado: 4 losangos) ─────────── */
export function IconePagamento({ metodo, cor, size = 22 }: { metodo: string | null; cor: string; size?: number }) {
  if (metodo === 'PIX') {
    const q = size * 0.34;
    const losango = { position: 'absolute' as const, width: q, height: q, borderRadius: q * 0.22, backgroundColor: cor, transform: [{ rotate: '45deg' }] };
    const c = size / 2 - q / 2;
    return (
      <View style={{ width: size, height: size }}>
        <View style={[losango, { top: c - q * 0.72, left: c }]} />
        <View style={[losango, { top: c + q * 0.72, left: c }]} />
        <View style={[losango, { top: c, left: c - q * 0.72 }]} />
        <View style={[losango, { top: c, left: c + q * 0.72 }]} />
      </View>
    );
  }
  if (metodo === 'DINHEIRO') return <Banknote size={size} color={cor} />;
  if (metodo === 'CARTEIRA_DIGITAL') return <Wallet size={size} color={cor} />;
  return <CreditCard size={size} color={cor} />;
}

/* ─── Balão sobre o mapa ("Minha localização" / destino) ─────────────── */
export function BalaoMapa({ p, titulo, linha, origem }: { p: RideRequestPalette; titulo: string; linha: string; origem: boolean }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={[bl.balao, { backgroundColor: p.balaoFundo, borderColor: p.balaoBorda }]}>
        <View style={[bl.iconeWrap, { backgroundColor: origem ? p.pinIconeOrigem + '22' : p.pinDestino + '22' }]}>
          <MapPin size={16} color={origem ? p.pinIconeOrigem : p.pinDestino} fill={origem ? p.pinIconeOrigem : p.pinDestino} />
        </View>
        <View style={{ maxWidth: 170 }}>
          <Text style={[bl.titulo, { color: p.balaoTitulo }]} numberOfLines={1}>{titulo}</Text>
          {!!linha && <Text style={[bl.linha, { color: p.balaoTexto }]} numberOfLines={1}>{linha}</Text>}
        </View>
      </View>
      <View style={[bl.bico, { borderTopColor: p.balaoBorda }]} />
      {/* ponto do mapa: origem = bolinha com anel; destino = gota */}
      {origem ? (
        <View style={[bl.origem, { backgroundColor: p.pinOrigemAnel, shadowColor: p.pinOrigem }]}>
          <View style={[bl.origemMiolo, { backgroundColor: p.pinOrigem }]} />
        </View>
      ) : (
        <View style={{ alignItems: 'center', marginTop: 2 }}>
          <View style={[bl.gota, { backgroundColor: p.pinDestino }]}>
            <View style={bl.gotaFuro} />
          </View>
        </View>
      )}
    </View>
  );
}

const bl = StyleSheet.create({
  balao: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingVertical: 8, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1,
  },
  iconeWrap: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontSize: 12.5, fontWeight: '700' },
  linha: { fontSize: 11, marginTop: 1 },
  bico: {
    width: 0, height: 0, marginTop: -1,
    borderLeftWidth: 7, borderRightWidth: 7, borderTopWidth: 8,
    borderLeftColor: 'transparent', borderRightColor: 'transparent',
  },
  origem: {
    width: 20, height: 20, borderRadius: 10, marginTop: 10, alignItems: 'center', justifyContent: 'center',
    shadowOpacity: 0.8, shadowRadius: 8, shadowOffset: { width: 0, height: 0 }, elevation: 6,
  },
  origemMiolo: { width: 12, height: 12, borderRadius: 6 },
  gota: {
    width: 22, height: 22, borderTopLeftRadius: 11, borderTopRightRadius: 11, borderBottomLeftRadius: 11,
    borderBottomRightRadius: 2, transform: [{ rotate: '45deg' }], alignItems: 'center', justifyContent: 'center', marginTop: 6,
  },
  gotaFuro: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FFFFFF' },
});

/* ─── Card de categoria do carrossel ─────────────────────────────────── */
export const LARGURA_CARD = 88;

export function CardCategoria({
  p, nome, imagem, passageiros, bagagens, preco, carregandoPreco, indisponivel, selecionado, selo, onPress, onLongPress,
}: {
  p: RideRequestPalette;
  nome: string;
  imagem: string | null;
  passageiros: number | null | undefined;
  bagagens: number | null | undefined;
  preco: string | null;
  carregandoPreco: boolean;
  indisponivel?: string;
  selecionado: boolean;
  selo: string | null;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const brilho = selecionado && p.brilho
    ? { shadowColor: p.brilho, shadowOpacity: 0.55, shadowRadius: 10, shadowOffset: { width: 0, height: 0 }, elevation: 10 }
    : null;
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      onLongPress={onLongPress}
      style={[
        cc.card,
        { backgroundColor: selecionado ? p.cardSelFundo : p.cardFundo, borderColor: selecionado ? p.cardSelBorda : p.cardBorda },
        selecionado && { borderWidth: 2 },
        brilho,
        !!indisponivel && { opacity: 0.55 },
      ]}
    >
      {selecionado && selo && p.seloNoTopo ? (
        <View style={cc.seloTopo}>
          <Star size={10} color={p.seloTexto} fill={p.seloTexto} />
          <Text style={[cc.seloTopoTexto, { color: p.seloTexto }]} numberOfLines={1}>{selo.toUpperCase()}</Text>
        </View>
      ) : null}
      <View style={cc.imagemWrap}>
        {imagem ? (
          <Image source={{ uri: imagem }} style={cc.imagem} resizeMode="contain" />
        ) : (
          <Car size={28} color={p.textoSec} strokeWidth={1.4} />
        )}
      </View>
      <Text style={[cc.nome, { color: p.texto }]} numberOfLines={1}>{nome}</Text>
      {(passageiros || bagagens != null) ? (
        <View style={cc.attrs}>
          {passageiros ? (
            <View style={cc.attr}><User size={10} color={p.textoSec} /><Text style={[cc.attrTxt, { color: p.textoSec }]}>{passageiros}</Text></View>
          ) : null}
          {bagagens != null ? (
            <View style={cc.attr}><Briefcase size={10} color={p.textoSec} /><Text style={[cc.attrTxt, { color: p.textoSec }]}>{bagagens}</Text></View>
          ) : null}
        </View>
      ) : <View style={{ height: 6 }} />}
      {indisponivel ? (
        <Text style={[cc.off, { color: p.erro }]} numberOfLines={3}>{indisponivel}</Text>
      ) : carregandoPreco && !preco ? (
        <ActivityIndicator size="small" color={p.destaque} style={{ marginTop: 6 }} />
      ) : (
        <Text style={[cc.preco, { color: selecionado ? p.precoSel : p.preco }]} numberOfLines={1} adjustsFontSizeToFit>{preco ?? '—'}</Text>
      )}
      {selecionado && selo && !p.seloNoTopo ? (
        <View style={[cc.seloBase, { backgroundColor: p.seloFundo }]}>
          <Star size={10} color={p.seloTexto} fill={p.seloTexto} />
          <Text style={[cc.seloBaseTexto, { color: p.seloTexto }]} numberOfLines={1}>{selo}</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const cc = StyleSheet.create({
  card: {
    width: LARGURA_CARD, borderRadius: 13, borderWidth: 1,
    paddingTop: 6, paddingBottom: 8, paddingHorizontal: 5, alignItems: 'center',
  },
  seloTopo: { flexDirection: 'row', alignItems: 'center', gap: 3, marginBottom: 2 },
  seloTopoTexto: { fontSize: 7.5, fontWeight: '800', letterSpacing: 0.3 },
  imagemWrap: { width: '100%', height: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 3 },
  imagem: { width: '100%', height: '100%' },
  nome: { fontSize: 11.5, fontWeight: '700' },
  attrs: { flexDirection: 'row', gap: 8, marginTop: 3 },
  attr: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  attrTxt: { fontSize: 10 },
  preco: { fontSize: 13, fontWeight: '800', marginTop: 4 },
  off: { fontSize: 9, textAlign: 'center', marginTop: 4 },
  seloBase: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 5, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  seloBaseTexto: { fontSize: 8, fontWeight: '700' },
});
