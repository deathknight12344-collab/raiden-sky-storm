// src/systems/coopSystem.ts - 三軌防失敗雙人合作系統 (v16.1)
// 軌 1：同機多點觸控 / 藍牙手把 2P / 本機雙分頁 (BroadcastChannel)
// 軌 2：PeerJS 1.5.4 動態載入 + 多重公開 STUN + ?room=XXXX + LINE 髒字容錯 + 8 秒逾時提示
// 軌 3：免伺服器原生 WebRTC 手動 SDP (Offer/Answer) 配對碼直連

export type CoopTrack = 'none' | 'local' | 'peerjs' | 'webrtc';
export type CoopRole = 'solo' | 'host' | 'client';

export interface CoopSnapshot {
  p1x: number;
  p1y: number;
  p2x: number;
  p2y: number;
  score: number;
  stageIdx: number;
  paused: boolean;
  bossHp?: number;
  bossBars?: number;
  bipolarFocus?: number;
  bipolarBurst?: number;
}

export interface CoopInputPacket {
  x: number;
  y: number;
  pause_req?: boolean;
}

export type CoopMessage =
  | { type: 'input'; payload: CoopInputPacket }
  | { type: 'snapshot'; payload: CoopSnapshot }
  | { type: 'pause_req'; paused: boolean }
  | { type: 'ping'; ts: number }
  | { type: 'pong'; ts: number };

export interface CoopCallbacks {
  onStatus?: (status: string, track: CoopTrack, role: CoopRole, connected: boolean) => void;
  onRemoteInput?: (input: CoopInputPacket) => void;
  onRemoteSnapshot?: (snap: CoopSnapshot) => void;
  onPauseRequest?: (paused: boolean) => void;
  onTimeoutSuggestManual?: () => void;
  onClientDisconnected?: () => void;
  onHostDisconnected?: () => void;
}

interface PeerLikeConn {
  open: boolean;
  on: (event: string, cb: (data?: unknown) => void) => void;
  send: (data: unknown) => void;
  close: () => void;
}

interface PeerLike {
  on: (event: string, cb: (arg?: unknown) => void) => void;
  connect: (id: string, opts?: Record<string, unknown>) => PeerLikeConn;
  destroy: () => void;
}

type PeerCtor = new (id?: string, opts?: Record<string, unknown>) => PeerLike;

declare global {
  interface Window {
    Peer?: PeerCtor;
  }
}

const PEERJS_CDNS = [
  'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
  'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
];

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

const BROADCAST_CHANNEL_NAME = 'raiden_sky_storm_coop_v16';

export function parseRoomCode(raw: string): string {
  if (!raw) return '';
  // Extract ?room=XXXX first if a full URL or LINE message was pasted
  const urlMatch = raw.match(/[?&]room=([A-Za-z0-9]{4})\b/i);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1].toUpperCase();
  }
  // Strip Chinese chars, emojis, URLs, spaces, punctuation; keep uppercase alphanumeric
  const strippedUrl = raw.replace(/https?:\/\/\S+/gi, ' ');
  const tokenMatch = strippedUrl.match(/\b([A-Za-z0-9]{4})\b/);
  if (tokenMatch && tokenMatch[1]) {
    return tokenMatch[1].toUpperCase();
  }
  const alnum = strippedUrl.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return alnum.slice(0, 4);
}

export function getUrlRoomCode(): string {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    return parseRoomCode(params.get('room') || '');
  } catch {
    return '';
  }
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function encodeSdp(desc: RTCSessionDescriptionInit): string {
  const json = JSON.stringify(desc);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function decodeSdp(code: string): RTCSessionDescriptionInit {
  const clean = code.trim().replace(/\s+/g, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return JSON.parse(new TextDecoder().decode(bytes)) as RTCSessionDescriptionInit;
}

function waitForIceGathering(pc: RTCPeerConnection, timeoutMs = 3000): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      pc.removeEventListener('icegatheringstatechange', onState);
      resolve();
    };
    const onState = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    pc.addEventListener('icegatheringstatechange', onState);
    window.setTimeout(finish, timeoutMs);
  });
}

export class CoopSystem {
  track: CoopTrack = 'none';
  role: CoopRole = 'solo';
  connected = false;
  roomCode = '';
  shareLink = '';
  remoteInput: CoopInputPacket | null = null;

  private callbacks: CoopCallbacks = {};
  private peer: PeerLike | null = null;
  private peerConn: PeerLikeConn | null = null;
  private bc: BroadcastChannel | null = null;
  private rtcPc: RTCPeerConnection | null = null;
  private rtcDc: RTCDataChannel | null = null;
  private connectTimeoutId: number | null = null;
  private heartbeatId: number | null = null;
  private lastPongAt = 0;
  private lastSnapshotAt = 0;

  setCallbacks(cb: CoopCallbacks): void {
    this.callbacks = cb;
  }

  private emitStatus(msg: string): void {
    this.callbacks.onStatus?.(msg, this.track, this.role, this.connected);
  }

  private clearTimers(): void {
    if (this.connectTimeoutId !== null) {
      window.clearTimeout(this.connectTimeoutId);
      this.connectTimeoutId = null;
    }
    if (this.heartbeatId !== null) {
      window.clearInterval(this.heartbeatId);
      this.heartbeatId = null;
    }
  }

  private startHeartbeat(): void {
    if (this.heartbeatId !== null) window.clearInterval(this.heartbeatId);
    this.lastPongAt = performance.now();
    this.heartbeatId = window.setInterval(() => {
      if (!this.connected) return;
      this.sendMessage({ type: 'ping', ts: performance.now() });
      const elapsed = performance.now() - this.lastPongAt;
      if (this.role === 'host' && elapsed > 4000) {
        this.handleDisconnect('client');
      } else if (this.role === 'client' && elapsed > 4500) {
        this.handleDisconnect('host');
      }
    }, 1500);
  }

  private handleDisconnect(target: 'client' | 'host'): void {
    this.clearTimers();
    this.connected = false;
    if (target === 'client') {
      this.emitStatus('⚠ 2P 斷線，已由 AI 僚機自動接管！');
      this.callbacks.onClientDisconnected?.();
    } else {
      this.emitStatus('⚠ 與房主斷線，已返回主選單大廳');
      this.callbacks.onHostDisconnected?.();
    }
  }

  private handleIncoming(raw: unknown): void {
    if (!raw || typeof raw !== 'object') return;
    const msg = raw as CoopMessage;
    if (msg.type === 'ping') {
      this.sendMessage({ type: 'pong', ts: msg.ts });
      return;
    }
    if (msg.type === 'pong') {
      this.lastPongAt = performance.now();
      return;
    }
    if (msg.type === 'pause_req') {
      this.callbacks.onPauseRequest?.(Boolean(msg.paused));
      return;
    }
    if (msg.type === 'input' && msg.payload) {
      this.lastPongAt = performance.now();
      this.remoteInput = msg.payload;
      if (typeof msg.payload.pause_req === 'boolean') {
        this.callbacks.onPauseRequest?.(msg.payload.pause_req);
      }
      this.callbacks.onRemoteInput?.(msg.payload);
      return;
    }
    if (msg.type === 'snapshot' && msg.payload) {
      this.lastPongAt = performance.now();
      this.callbacks.onRemoteSnapshot?.(msg.payload);
    }
  }

  sendMessage(msg: CoopMessage): void {
    try {
      if (this.track === 'local' && this.bc) {
        this.bc.postMessage(msg);
      } else if (this.track === 'peerjs' && this.peerConn && this.peerConn.open) {
        this.peerConn.send(msg);
      } else if (this.track === 'webrtc' && this.rtcDc && this.rtcDc.readyState === 'open') {
        this.rtcDc.send(JSON.stringify(msg));
      }
    } catch {
      // Ignore transient transport send errors
    }
  }

  sendSnapshotThrottled(snap: CoopSnapshot): void {
    if (!this.connected || this.role !== 'host') return;
    const now = performance.now();
    if (now - this.lastSnapshotAt < 50) return; // ~20Hz
    this.lastSnapshotAt = now;
    this.sendMessage({ type: 'snapshot', payload: snap });
  }

  sendPauseRequest(paused: boolean): void {
    if (!this.connected) return;
    this.sendMessage({ type: 'pause_req', paused });
  }

  disconnect(): void {
    this.clearTimers();
    try {
      this.bc?.close();
    } catch {
      // ignore
    }
    this.bc = null;
    try {
      this.peerConn?.close();
      this.peer?.destroy();
    } catch {
      // ignore
    }
    this.peerConn = null;
    this.peer = null;
    try {
      this.rtcDc?.close();
      this.rtcPc?.close();
    } catch {
      // ignore
    }
    this.rtcDc = null;
    this.rtcPc = null;
    this.track = 'none';
    this.role = 'solo';
    this.connected = false;
    this.roomCode = '';
    this.shareLink = '';
    this.remoteInput = null;
    this.emitStatus('未連線（單人模式）');
  }

  // =========================================================================
  // Track 1: Local Multi-Touch / Bluetooth Gamepad 2P / Dual-Tab
  // =========================================================================
  startLocalCoop(mode: 'multitouch' | 'dual_tab', role: 'host' | 'client' = 'host'): void {
    this.disconnect();
    this.track = 'local';
    this.role = role;
    this.connected = true;

    if (mode === 'dual_tab' && typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      this.bc.onmessage = (ev) => this.handleIncoming(ev.data);
      this.startHeartbeat();
      this.emitStatus(
        role === 'host'
          ? '軌 1 雙分頁 Host 已就緒（請在另一分頁點「雙分頁 Join」）'
          : '軌 1 雙分頁 Join 已連線！'
      );
    } else {
      this.emitStatus('軌 1 已啟動：左半屏 1P / 右半屏 2P 多點觸控 & 藍牙手把 2P');
    }
  }

  // =========================================================================
  // Track 2: Dynamic PeerJS 1.5.4 + Multi-STUN + ?room=XXXX + 8s Timeout
  // =========================================================================
  private loadPeerJs(): Promise<PeerCtor> {
    if (typeof window !== 'undefined' && window.Peer) {
      return Promise.resolve(window.Peer);
    }
    return new Promise((resolve, reject) => {
      let idx = 0;
      const tryNext = () => {
        if (idx >= PEERJS_CDNS.length) {
          reject(new Error('PeerJS CDN unavailable'));
          return;
        }
        const script = document.createElement('script');
        script.src = PEERJS_CDNS[idx++];
        script.async = true;
        script.onload = () => {
          if (window.Peer) resolve(window.Peer);
          else tryNext();
        };
        script.onerror = () => tryNext();
        document.head.appendChild(script);
      };
      tryNext();
    });
  }

  async hostPeerRoom(): Promise<{ code: string; link: string } | null> {
    this.disconnect();
    this.track = 'peerjs';
    this.role = 'host';
    this.emitStatus('正在載入 PeerJS 1.5.4 並建立房間...');

    try {
      const Peer = await this.loadPeerJs();
      const code = generateRoomCode();
      this.roomCode = code;
      const base =
        typeof window !== 'undefined'
          ? `${window.location.origin}${window.location.pathname}`
          : '';
      this.shareLink = `${base}?room=${code}`;

      const peer = new Peer(`raiden16-${code}`, {
        config: { iceServers: ICE_SERVERS },
      });
      this.peer = peer;

      this.connectTimeoutId = window.setTimeout(() => {
        if (!this.connected && this.track === 'peerjs') {
          this.emitStatus('⚠ PeerJS 建立逾時（8s），可切換軌 3 手動配對碼');
          this.callbacks.onTimeoutSuggestManual?.();
        }
      }, 8000);

      peer.on('open', () => {
        this.emitStatus(`房間已建立：${code}（等待 2P 加入...）`);
      });

      peer.on('connection', (rawConn) => {
        const conn = rawConn as PeerLikeConn;
        this.peerConn = conn;
        conn.on('open', () => {
          this.clearTimers();
          this.connected = true;
          this.startHeartbeat();
          this.emitStatus(`✅ 軌 2 已連線！房號 ${code}（1.5x 雙打難度）`);
        });
        conn.on('data', (data) => this.handleIncoming(data));
        conn.on('close', () => this.handleDisconnect('client'));
      });

      peer.on('error', () => {
        this.emitStatus('⚠ PeerJS 連線失敗，建議切換軌 3 手動 SDP');
        this.callbacks.onTimeoutSuggestManual?.();
      });

      return { code, link: this.shareLink };
    } catch {
      this.emitStatus('⚠ 無法載入 PeerJS CDN，請切換軌 3 手動 SDP');
      this.callbacks.onTimeoutSuggestManual?.();
      return null;
    }
  }

  async joinPeerRoom(rawInput: string): Promise<boolean> {
    const code = parseRoomCode(rawInput);
    if (code.length < 4) {
      this.emitStatus('⚠ 無法辨識房號，請貼上 4 碼房號或完整連結');
      return false;
    }

    this.disconnect();
    this.track = 'peerjs';
    this.role = 'client';
    this.roomCode = code;
    this.emitStatus(`正在連線至房間 ${code}...`);

    try {
      const Peer = await this.loadPeerJs();
      const peer = new Peer(undefined, {
        config: { iceServers: ICE_SERVERS },
      });
      this.peer = peer;

      this.connectTimeoutId = window.setTimeout(() => {
        if (!this.connected && this.track === 'peerjs') {
          this.emitStatus('⚠ 連線逾時（8 秒），建議切換軌 3 手動配對碼');
          this.callbacks.onTimeoutSuggestManual?.();
        }
      }, 8000);

      peer.on('open', () => {
        const conn = peer.connect(`raiden16-${code}`, { reliable: true });
        this.peerConn = conn;
        conn.on('open', () => {
          this.clearTimers();
          this.connected = true;
          this.startHeartbeat();
          this.emitStatus(`✅ 已加入房間 ${code}！`);
        });
        conn.on('data', (data) => this.handleIncoming(data));
        conn.on('close', () => this.handleDisconnect('host'));
      });

      peer.on('error', () => {
        this.emitStatus('⚠ 加入房間失敗，請切換軌 3 手動 SDP');
        this.callbacks.onTimeoutSuggestManual?.();
      });
      return true;
    } catch {
      this.emitStatus('⚠ 無法載入 PeerJS CDN，請切換軌 3 手動 SDP');
      this.callbacks.onTimeoutSuggestManual?.();
      return false;
    }
  }

  // =========================================================================
  // Track 3: Serverless Native WebRTC Manual SDP (Offer / Answer)
  // =========================================================================
  private attachRtcChannel(dc: RTCDataChannel, role: 'host' | 'client'): void {
    this.rtcDc = dc;
    dc.onopen = () => {
      this.clearTimers();
      this.connected = true;
      this.startHeartbeat();
      this.emitStatus(`✅ 軌 3 原生 WebRTC 直連成功！（${role === 'host' ? 'Host' : 'Client'}）`);
    };
    dc.onmessage = (ev) => {
      try {
        this.handleIncoming(JSON.parse(String(ev.data)));
      } catch {
        // ignore malformed packet
      }
    };
    dc.onclose = () => this.handleDisconnect(role === 'host' ? 'client' : 'host');
  }

  async createManualOffer(): Promise<string> {
    this.disconnect();
    this.track = 'webrtc';
    this.role = 'host';
    this.emitStatus('正在產生軌 3 Offer 配對碼...');

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.rtcPc = pc;
    const dc = pc.createDataChannel('raiden-coop');
    this.attachRtcChannel(dc, 'host');

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitForIceGathering(pc, 3000);
    const code = pc.localDescription ? encodeSdp(pc.localDescription) : '';
    this.emitStatus('Offer 已產生！請複製貼給 2P');
    return code;
  }

  async acceptManualOfferAndCreateAnswer(offerCode: string): Promise<string> {
    this.disconnect();
    this.track = 'webrtc';
    this.role = 'client';
    this.emitStatus('正在解析 Offer 並產生 Answer...');

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.rtcPc = pc;
    pc.ondatachannel = (ev) => {
      this.attachRtcChannel(ev.channel, 'client');
    };

    const offerDesc = decodeSdp(offerCode);
    await pc.setRemoteDescription(offerDesc);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitForIceGathering(pc, 3000);
    const code = pc.localDescription ? encodeSdp(pc.localDescription) : '';
    this.emitStatus('Answer 已產生！請複製貼回給房主 (Host)');
    return code;
  }

  async completeManualAnswer(answerCode: string): Promise<void> {
    if (!this.rtcPc) {
      this.emitStatus('⚠ 請先點擊「1. Host 產生 Offer」');
      return;
    }
    const answerDesc = decodeSdp(answerCode);
    await this.rtcPc.setRemoteDescription(answerDesc);
    this.emitStatus('已套用 Answer，正在建立 P2P 通道...');
  }
}

export const coopSys = new CoopSystem();
