import { io, type Socket } from 'socket.io-client';
import { API_BASE_URL } from './api-client';
import { useAuthStore } from '@/stores/auth.store';

let socketInstance: Socket | null = null;
let lastToken: string | null = null;

export function getRealtimeSocket(): Socket {
  const token = useAuthStore.getState().accessToken;

  if (socketInstance && lastToken === token) {
    return socketInstance;
  }

  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }

  lastToken = token;
  socketInstance = io(`${API_BASE_URL}/realtime`, {
    transports: ['websocket', 'polling'],
    autoConnect: false,
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
    auth: {
      token: token ?? '',
    },
  });

  return socketInstance;
}

export function disconnectRealtimeSocket(): void {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
    lastToken = null;
  }
}
