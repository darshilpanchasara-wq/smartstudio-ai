import { io } from 'socket.io-client';
import { api } from './api';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;

let realSocket = null;
let realtimeChecked = false;
let realtimeSupported = Boolean(import.meta.env.VITE_SOCKET_URL);
const pendingListeners = new Map();
const pendingEmits = [];

function attachRealSocket() {
  if (realSocket) return realSocket;
  realSocket = io(SOCKET_URL, {
    autoConnect: true,
    transports: ['websocket', 'polling'],
  });
  for (const [ev, handlers] of pendingListeners.entries()) {
    for (const fn of handlers) realSocket.on(ev, fn);
  }
  while (pendingEmits.length > 0) {
    const [ev, args] = pendingEmits.shift();
    realSocket.emit(ev, ...args);
  }
  return realSocket;
}

async function ensureRealtimeProbe() {
  if (realtimeChecked) return;
  realtimeChecked = true;
  if (realtimeSupported) {
    attachRealSocket();
    return;
  }
  try {
    const res = await api.get('/health');
    if (res.data?.data?.realtime === true) {
      realtimeSupported = true;
      attachRealSocket();
    }
  } catch {
    // Keep silent fallback when realtime socket server is unavailable
  }
}

const socketProxy = {
  on(event, handler) {
    if (!pendingListeners.has(event)) pendingListeners.set(event, new Set());
    pendingListeners.get(event).add(handler);
    if (realSocket) realSocket.on(event, handler);
    else void ensureRealtimeProbe();
    return socketProxy;
  },
  off(event, handler) {
    if (pendingListeners.has(event)) {
      if (handler) pendingListeners.get(event).delete(handler);
      else pendingListeners.delete(event);
    }
    if (realSocket) realSocket.off(event, handler);
    return socketProxy;
  },
  emit(event, ...args) {
    if (realSocket) {
      realSocket.emit(event, ...args);
    } else if (realtimeSupported) {
      pendingEmits.push([event, args]);
      attachRealSocket();
    } else {
      pendingEmits.push([event, args]);
      void ensureRealtimeProbe();
    }
    return socketProxy;
  },
  disconnect() {
    if (realSocket) realSocket.disconnect();
  },
};

export function getSocket() {
  void ensureRealtimeProbe();
  return socketProxy;
}
