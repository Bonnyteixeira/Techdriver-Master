import { io, Socket } from 'socket.io-client';
import * as SecureStore from 'expo-secure-store';
import { WS_URL } from '../api/axios';

export interface RideSolicitadaPayload {
  id: string;
  passageiroNome: string;
  origem: string;
  destino: string;
  distanciaKm: number;
  tempoMin: number;
  valor: number;
  categoria: string;
}

export interface RideStatusPayload {
  corridaId: string;
  status: string;
  motoristaNome?: string;
  motoristaId?: string;
  lat?: number;
  lng?: number;
}

export interface DriverLocationPayload {
  motoristaId: string;
  lat: number;
  lng: number;
}

type SocketEvent =
  | 'ride.requested'
  | 'ride.accepted'
  | 'ride.started'
  | 'ride.completed'
  | 'ride.cancelled'
  | 'driver.location'
  | 'passenger.notification';

class SocketService {
  private socket: Socket | null = null;

  async connect(): Promise<void> {
    if (this.socket?.connected) return;

    const token = await SecureStore.getItemAsync('access_token');

    this.socket = io(WS_URL, {
      auth: { token },
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 2000,
    });

    this.socket.on('connect', () => {
      console.log('[Socket] conectado:', this.socket?.id);
    });

    this.socket.on('disconnect', (reason) => {
      console.log('[Socket] desconectado:', reason);
    });

    this.socket.on('connect_error', (err) => {
      console.warn('[Socket] erro de conexão:', err.message);
    });
  }

  disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
  }

  emit(event: string, data?: unknown): void {
    this.socket?.emit(event, data);
  }

  on<T = unknown>(event: SocketEvent, handler: (data: T) => void): void {
    this.socket?.on(event, handler);
  }

  off(event: SocketEvent, handler?: (...args: unknown[]) => void): void {
    this.socket?.off(event, handler);
  }

  isConnected(): boolean {
    return this.socket?.connected ?? false;
  }

  driverOnline(motoristaId: string): void {
    this.emit('driver.online', { motoristaId });
  }

  driverOffline(motoristaId: string): void {
    this.emit('driver.offline', { motoristaId });
  }

  sendLocation(motoristaId: string, lat: number, lng: number): void {
    this.emit('driver.location', { motoristaId, lat, lng });
  }
}

export const socketService = new SocketService();
