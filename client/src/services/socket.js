import { io } from 'socket.io-client';
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;
let socket = null;
export function getSocket() {
    if (!socket) {
        socket = io(SOCKET_URL, {
            autoConnect: true,
            transports: ['websocket', 'polling'],
        });
    }
    return socket;
}
