import { io, type Socket } from 'socket.io-client';
import type { TrackingClientToServerEvents, TrackingServerToClientEvents } from '#shared/types/tracking';

export type TrackingSocket = Socket<TrackingServerToClientEvents, TrackingClientToServerEvents>;

/**
 * Opens a Socket.io connection to the tracking server. Browser only: call it
 * from onMounted, never during server-side rendering.
 */
export function createTrackingSocket(trackingServerUrl: string): TrackingSocket {
  return io(trackingServerUrl, {
    // Go straight to WebSocket: polling adds latency, and Fly.io supports WebSockets.
    transports: ['websocket'],
  });
}
