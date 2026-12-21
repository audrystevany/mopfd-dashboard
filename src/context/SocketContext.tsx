import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';
import { setApiSocketId } from '../lib/api';
import { getAccessToken, refreshAccessToken } from '../lib/auth';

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
    // Server menolak koneksi realtime tanpa token login - token (di memori)
    // dibaca ulang tiap (re)connect.
    const s = io({
      auth: (cb) => cb({ token: getAccessToken() || '' }),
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
    // Ditolak saat handshake (token 15 menit sudah habis) atau diputus server
    // (hak akses berubah): minta token baru lalu konek lagi. Socket.IO nggak
    // reconnect otomatis untuk dua kasus ini.
    let mencoba = false;
    const sambungUlang = async () => {
      if (mencoba) return;
      mencoba = true;
      try {
        const r = await refreshAccessToken();
        if (r) s.connect();
      } finally {
        mencoba = false;
      }
    };
    s.on('connect_error', (err) => {
      if (err?.message === 'unauthorized') sambungUlang();
    });
    s.on('disconnect', (reason) => {
      setConnected(false);
      setApiSocketId(null);
      if (reason === 'io server disconnect') sambungUlang();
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