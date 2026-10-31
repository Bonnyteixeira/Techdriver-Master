import React from 'react';
import {
  Activity, AlertTriangle, Award, BarChart3, Bell, Briefcase, Building2, Calendar, Car, Check, CheckCircle,
  CheckCircle2, Clock, Cpu, CreditCard, DollarSign, FileCheck, FileSignature, FileSpreadsheet, FileText, Fuel,
  Gift, Globe, Globe2, GraduationCap, Handshake, Headphones, HeartHandshake, History, KeyRound, Layers,
  LayoutDashboard, LifeBuoy, LineChart, Lock, Mail, Map, MapPin, MapPinned, Megaphone, MessageCircle,
  MessageSquare, Monitor, Navigation, Palette, Percent, Phone, PhoneCall, PieChart, Rocket, Route, Scale,
  Server, Settings, Shield, ShieldCheck, SlidersHorizontal, Smartphone, Sparkles, Star, Store, Target, Ticket,
  Timer, TrendingUp, Truck, User, UserCheck, Users, Wallet, Wrench, Zap, type LucideIcon, type LucideProps,
} from 'lucide-react';

// Ícones que o Painel pode escolher para o site. Mesma lista de ICONES em
// backend/src/site-content/site-content.schema.ts — o teste do backend
// (site-content.secoes.spec.ts) falha se algum nome faltar aqui.
export const ICONES: Record<string, LucideIcon> = {
  Activity, AlertTriangle, Award, BarChart3, Bell, Briefcase, Building2, Calendar, Car, Check, CheckCircle,
  CheckCircle2, Clock, Cpu, CreditCard, DollarSign, FileCheck, FileSignature, FileSpreadsheet, FileText, Fuel,
  Gift, Globe, Globe2, GraduationCap, Handshake, Headphones, HeartHandshake, History, KeyRound, Layers,
  LayoutDashboard, LifeBuoy, LineChart, Lock, Mail, Map, MapPin, MapPinned, Megaphone, MessageCircle,
  MessageSquare, Monitor, Navigation, Palette, Percent, Phone, PhoneCall, PieChart, Rocket, Route, Scale,
  Server, Settings, Shield, ShieldCheck, SlidersHorizontal, Smartphone, Sparkles, Star, Store, Target, Ticket,
  Timer, TrendingUp, Truck, User, UserCheck, Users, Wallet, Wrench, Zap,
};

/** Desenha o ícone pelo nome gravado no conteúdo (nome desconhecido → nada, nunca quebra a página). */
export const Icone: React.FC<{ nome: string } & LucideProps> = ({ nome, ...props }) => {
  const C = ICONES[nome];
  return C ? <C {...props} /> : null;
};
