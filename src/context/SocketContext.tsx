import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';
import { setApiSocketId } from '../lib/api';

// ============================================================================
// SocketContext - satu koneksi Socket.IO dipakai bareng seluruh app. Connect
// otomatis pas app dibuka, reconnect otomatis kalau putus (bawaan
// socket.io-client, tinggal di-configure). Komponen lain (lewat store.tsx)
// tinggal `useSocket()` buat ambil instance socket & status koneksinya, terus
// `socket.on('resource:action', handler)` buat dengerin event realtime.
// ============================================================================

interface SocketContextValue {
  socket: Socket | null;
  connected: boolean;
}

const SocketContext = createContext<SocketContextValue>({ socket: null, connected: false });

export function useSocket() {
  return useContext(SocketContext);
}

export function SocketProvider({ children }: { children: ReactNode }) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    // Nempel ke origin yang sama (server Express + Socket.IO jalan di port
    // yang sama) - jadi nggak perlu hardcode URL, otomatis kebawa kemanapun
    // app-nya di-deploy.
    const s = io({
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    s.on('connect', () => {
      setConnected(true);
      // Kasih tau api.ts siapa kita, biar perubahan yang KITA bikin nggak
      // dipantulkan balik ke kita sendiri lewat socket (bikin remount/glitch).
      setApiSocketId(s.id ?? null);
    });
    s.on('disconnect', () => {
      setConnected(false);
      setApiSocketId(null);
    });
    s.on('reconnect', () => {
      setConnected(true);
      setApiSocketId(s.id ?? null);
    });

    setSocket(s);

    return () => {
      s.disconnect();
    };
  }, []);

  return (
    <SocketContext.Provider value={{ socket, connected }}>
      {children}
    </SocketContext.Provider>
  );
}