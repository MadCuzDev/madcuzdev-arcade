'use strict';

// Free Firebase Spark Plan Co-op Transport for Helios Breach.
// Runs CoopRoom in the Host's browser at locked 60Hz (driven directly by requestAnimationFrame
// with zero JSON roundtrip for Host, plus background watchdog if tab is hidden).
// Uses Firebase Realtime Database REST API (zero external SDKs!) for 4-letter Room Code
// signaling -> dual WebRTC P2P DataChannels (ordered control + unordered 30Hz state stream
// with zero head-of-line blocking), with automatic RTDB Relay fallback on strict NATs!
(function (root) {
  const DEFAULT_DB_URL = 'https://madcuzdev-arcade-238f7-default-rtdb.firebaseio.com';
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const ICE_CONFIG = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' }
    ]
  };
  const ROOM_TTL_MS = 30 * 60 * 1000;
  const GUEST_SNAP_INTERVAL = 1 / 30;
  const RELAY_SNAP_INTERVAL = 0.065;

  function genCode() {
    let out = '';
    for (let i = 0; i < 4; i++) {
      out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    return out;
  }

  function genToken() {
    let out = '';
    for (let i = 0; i < 32; i++) {
      out += Math.floor(Math.random() * 16).toString(16);
    }
    return out;
  }

  function sanitizeName(raw, fallback) {
    if (typeof raw !== 'string') return fallback;
    const cleaned = raw.replace(/[^A-Za-z0-9 _-]/g, '').trim().slice(0, 14);
    return cleaned || fallback;
  }

  function sanitizeCode(raw) {
    if (typeof raw !== 'string') return '';
    return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  }

  async function rtdbReq(dbUrl, path, method, body, keepalive) {
    const url = dbUrl.replace(/\/+$/, '') + '/' + path.replace(/^\/+/, '') + '.json';
    const opts = {
      method: method || 'GET',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      keepalive: Boolean(keepalive)
    };
    const res = await fetch(url, opts);
    if (!res.ok) {
      const err = new Error('RTDB HTTP ' + res.status);
      err.status = res.status;
      throw err;
    }
    if (method === 'DELETE') return null;
    try { return await res.json(); } catch { return null; }
  }

  function waitIceGather(pc, timeoutMs) {
    return new Promise(resolve => {
      if (pc.iceGatheringState === 'complete') return resolve();
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', onState);
        pc.removeEventListener('icecandidate', onCand);
        resolve();
      };
      const onState = () => { if (pc.iceGatheringState === 'complete') finish(); };
      const onCand = e => { if (!e.candidate) finish(); };
      const timer = setTimeout(finish, timeoutMs || 2200);
      pc.addEventListener('icegatheringstatechange', onState);
      pc.addEventListener('icecandidate', onCand);
    });
  }

  class FirebaseCoopSocket {
    constructor(dbUrl) {
      this.dbUrl = dbUrl || DEFAULT_DB_URL;
      this.readyState = 0; // 0 CONNECTING, 1 OPEN, 3 CLOSED
      this.onopen = null;
      this.onmessage = null;
      this.onerror = null;
      this.onclose = null;

      this.role = null; // 'host' | 'guest'
      this.code = '';
      this.room = null;
      this.transport = 'none'; // 'webrtc' | 'relay' | 'none'

      // Host internals
      this.simTimer = null;
      this.pollTimer = null;
      this.lastStep = 0;
      this.lastHostFrame = 0;
      this.guestSnapAccum = 0;
      this.relaySnapAccum = 0;
      this.handledJoinId = '';
      this.handledRelayId = '';
      this.guestPc = null;
      this.guestCtrlDc = null;
      this.guestStateDc = null;
      this.guestConnected = false;
      this.relayH2cSeq = 0;
      this.relayLastC2hSeq = 0;
      this.relayInFlight = false;
      this.pendingGuestEvents = [];

      // Guest internals
      this.pc = null;
      this.ctrlDc = null;
      this.stateDc = null;
      this.guestJoinId = '';
      this.guestPollTimer = null;
      this.guestFallbackTimer = null;
      this.guestRelayTimer = null;
      this.guestC2hSeq = 0;
      this.guestLastH2cSeq = 0;
      this.guestPendingOut = [];
      this.guestLatestIn = null;
      this.guestSendBusy = false;
      this.guestRecvBusy = false;
      this.joinPayload = null;

      this._onUnload = () => {
        if (this.role === 'host' && this.code) {
          rtdbReq(this.dbUrl, 'helios_rooms/' + this.code, 'DELETE', undefined, true).catch(() => {});
        }
      };
      if (typeof window !== 'undefined') {
        window.addEventListener('beforeunload', this._onUnload);
      }

      // Open immediately so Helios Breach's coopConnect flow can send 'create' or 'join'
      setTimeout(() => {
        if (this.readyState !== 0) return;
        this.readyState = 1;
        if (this.onopen) this.onopen();
      }, 0);
    }

    // Zero-serialization local delivery for Host (passes parsed object directly!)
    _emit(obj) {
      if (this.readyState === 3 || !this.onmessage) return;
      try {
        this.onmessage({ parsed: obj });
      } catch {}
    }

    _emitErr(code, msg) {
      this._emit({ t: 'err', code: code || 'COOP_ERR', msg: msg || 'Co-op connection error.' });
    }

    send(raw) {
      if (this.readyState !== 1) return;
      let msg;
      try { msg = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return; }
      if (!msg || typeof msg.t !== 'string') return;

      if (msg.t === 'create') {
        this._startHost(msg);
        return;
      }
      if (msg.t === 'join') {
        this._startGuest(msg);
        return;
      }
      if (msg.t === 'leave') {
        this._cleanup();
        this._emit({ t: 'left' });
        return;
      }

      if (this.role === 'host') {
        this._handleHostMsg(0, msg);
      } else if (this.role === 'guest') {
        this._guestSend(msg);
      }
    }

    // Direct object send (skips JSON.stringify/parse on the local Host hot path!)
    sendObj(msg) {
      if (this.readyState !== 1 || !msg || typeof msg.t !== 'string') return;
      if (msg.t === 'create') { this._startHost(msg); return; }
      if (msg.t === 'join') { this._startGuest(msg); return; }
      if (msg.t === 'leave') { this._cleanup(); this._emit({ t: 'left' }); return; }
      if (this.role === 'host') {
        this._handleHostMsg(0, msg);
      } else if (this.role === 'guest') {
        this._guestSend(msg);
      }
    }

    close() {
      if (this.readyState === 3) return;
      this._cleanup();
      this.readyState = 3;
      if (typeof window !== 'undefined') {
        window.removeEventListener('beforeunload', this._onUnload);
      }
      if (this.onclose) {
        try { this.onclose(); } catch {}
      }
    }

    _cleanup() {
      if (this.simTimer) { clearInterval(this.simTimer); this.simTimer = null; }
      if (this.pollTimer) { clearInterval(this.pollTimer); this.pollTimer = null; }
      if (this.guestPollTimer) { clearInterval(this.guestPollTimer); this.guestPollTimer = null; }
      if (this.guestFallbackTimer) { clearTimeout(this.guestFallbackTimer); this.guestFallbackTimer = null; }
      if (this.guestRelayTimer) { clearInterval(this.guestRelayTimer); this.guestRelayTimer = null; }

      if (this.guestStateDc) { try { this.guestStateDc.close(); } catch {} this.guestStateDc = null; }
      if (this.guestCtrlDc) { try { this.guestCtrlDc.close(); } catch {} this.guestCtrlDc = null; }
      if (this.guestPc) { try { this.guestPc.close(); } catch {} this.guestPc = null; }
      if (this.stateDc) { try { this.stateDc.close(); } catch {} this.stateDc = null; }
      if (this.ctrlDc) { try { this.ctrlDc.close(); } catch {} this.ctrlDc = null; }
      if (this.pc) { try { this.pc.close(); } catch {} this.pc = null; }

      if (this.role === 'host' && this.code) {
        const oldCode = this.code;
        rtdbReq(this.dbUrl, 'helios_rooms/' + oldCode, 'DELETE', undefined, true).catch(() => {});
      }
      this.role = null;
      this.code = '';
      this.room = null;
      this.guestConnected = false;
      this.transport = 'none';
      this.pendingGuestEvents = [];
    }

    // =========================================================================
    // HOST MODE (Locked 60Hz rAF physics, 0ms local Host, 30Hz P2P Guest)
    // =========================================================================
    async _startHost(msg) {
      this._cleanup();
      const Engine = root.HeliosCoopEngine;
      if (!Engine || !Engine.CoopRoom) {
        this._emitErr('NO_ENGINE', 'Co-op engine script failed to load.');
        return;
      }

      const code = genCode();
      const room = new Engine.CoopRoom(code);
      const p0 = room.pilots[0];
      p0.connected = true;
      p0.name = sanitizeName(msg.name, 'VANGUARD-1');
      p0.token = genToken();
      room.hostSlot = 0;

      // Publish room record to Firebase RTDB so Guest can discover & signal!
      try {
        await rtdbReq(this.dbUrl, 'helios_rooms/' + code, 'PUT', {
          meta: { created: Date.now(), host: p0.name, v: 2 }
        });
      } catch (e) {
        if (e && (e.status === 404 || e.status === 401 || e.status === 403)) {
          this._emitErr('RTDB_SETUP', 'Enable Firebase Realtime Database in Firebase Console to host online co-op.');
        } else {
          this._emitErr('NET_ERR', 'Could not reach Firebase signaling server.');
        }
        return;
      }

      if (this.readyState === 3) {
        rtdbReq(this.dbUrl, 'helios_rooms/' + code, 'DELETE').catch(() => {});
        return;
      }

      this.role = 'host';
      this.code = code;
      this.room = room;
      this.handledJoinId = '';
      this.handledRelayId = '';
      this.guestConnected = false;
      this.transport = 'none';
      this.pendingGuestEvents = [];
      this.relayH2cSeq = 0;
      this.relayLastC2hSeq = 0;

      this._emit({ t: 'joined', code, slot: 0, token: p0.token, host: 0 });
      this._broadcastRoom(true);

      this.lastStep = performance.now();
      this.lastHostFrame = this.lastStep;
      this.guestSnapAccum = 0;
      this.relaySnapAccum = 0;

      // Background watchdog: only steps if hostFrame() hasn't fired recently (e.g. tab hidden)
      this.simTimer = setInterval(() => this._hostBackgroundWatchdog(), 33);

      // Poll for Guest WebRTC offers & RTDB relay fallback messages until Guest connects
      this._startHostSignalingPoll();
    }

    _startHostSignalingPoll() {
      if (this.pollTimer) clearInterval(this.pollTimer);
      this.pollTimer = setInterval(() => this._hostPollSignaling(), 650);
    }

    // Called directly every requestAnimationFrame by Helios Breach (60Hz lockstep!)
    hostFrame(dt) {
      if (!this.room || this.role !== 'host') return;
      const now = performance.now();
      this.lastHostFrame = now;
      this.lastStep = now;
      const clampedDt = Math.min(0.04, Math.max(0.001, dt || 0.016));
      this._stepAndDispatch(clampedDt);
    }

    _hostBackgroundWatchdog() {
      if (!this.room || this.role !== 'host') return;
      const now = performance.now();
      if (now - this.lastHostFrame < 75) return; // rAF is actively driving at 60Hz!
      const dt = Math.min(0.04, Math.max(0.001, (now - this.lastStep) / 1000));
      this.lastStep = now;
      this._stepAndDispatch(dt);
    }

    _stepAndDispatch(dt) {
      const prevMode = this.room.mode;
      if (this.room.mode === 'play') {
        this.room.step(dt);
      }
      const modeChanged = this.room.mode !== prevMode;
      const events = this.room.events.splice(0, this.room.events.length);

      // 1. Host (slot 0) gets 60Hz direct in-memory snapshot (0ms latency, zero JSON parse!)
      if (this.room.mode === 'play' || modeChanged || events.length > 0) {
        this._emit(this.room.getSnapshot(0, events));
      }

      // 2. Guest (slot 1) receives 30Hz state updates + reliable discrete events
      if (!this.guestConnected) return;

      for (let i = 0; i < events.length; i++) {
        this.pendingGuestEvents.push(events[i]);
      }
      if (this.pendingGuestEvents.length > 60) {
        this.pendingGuestEvents = this.pendingGuestEvents.slice(-60);
      }

      this.guestSnapAccum += dt;
      this.relaySnapAccum += dt;

      if (this.transport === 'webrtc') {
        if (modeChanged) {
          this.guestSnapAccum = 0;
          const evOut = this.pendingGuestEvents.splice(0, this.pendingGuestEvents.length);
          this._sendGuestReliable(this.room.getSnapshot(1, evOut));
        } else if (this.room.mode === 'play' && this.guestSnapAccum >= GUEST_SNAP_INTERVAL) {
          this.guestSnapAccum = Math.min(this.guestSnapAccum - GUEST_SNAP_INTERVAL, GUEST_SNAP_INTERVAL);
          const evOut = this.pendingGuestEvents.splice(0, this.pendingGuestEvents.length);
          // Send continuous state on unordered/unreliable channel (zero head-of-line blocking!)
          if (this.guestStateDc && this.guestStateDc.readyState === 'open') {
            if (evOut.length > 0) {
              this._sendGuestReliable({ t: 'ev', ev: evOut });
            }
            const raw = JSON.stringify(this.room.getSnapshot(1, []));
            // Keep unordered UDP/SCTP packets safely under the 16KB WebRTC MTU; route giant Wave 80+ frames reliably
            if (raw.length <= 15500) {
              if (this.guestStateDc.bufferedAmount < 32768) {
                try { this.guestStateDc.send(raw); } catch {}
              }
            } else if (this.guestCtrlDc && this.guestCtrlDc.readyState === 'open' && this.guestCtrlDc.bufferedAmount < 65536) {
              try { this.guestCtrlDc.send(raw); } catch {}
            }
          } else {
            this._sendGuestReliable(this.room.getSnapshot(1, evOut));
          }
        } else if (this.room.mode !== 'play' && this.pendingGuestEvents.length > 0) {
          const evOut = this.pendingGuestEvents.splice(0, this.pendingGuestEvents.length);
          this._sendGuestReliable(this.room.getSnapshot(1, evOut));
        }
      } else if (this.transport === 'relay') {
        if ((modeChanged || (this.room.mode === 'play' && this.relaySnapAccum >= RELAY_SNAP_INTERVAL) || (this.room.mode !== 'play' && this.pendingGuestEvents.length > 0)) && !this.relayInFlight) {
          this.relaySnapAccum = 0;
          const evOut = this.pendingGuestEvents.splice(0, this.pendingGuestEvents.length);
          const snap = this.room.getSnapshot(1, evOut);
          this._hostPushRelay({ seq: ++this.relayH2cSeq, snap });
        }
      }
    }

    _broadcastRoom(reliable = true) {
      if (!this.room) return;
      const events = this.room.events.splice(0, this.room.events.length);
      this._emit(this.room.getSnapshot(0, events));

      if (!this.guestConnected) return;
      for (let i = 0; i < events.length; i++) this.pendingGuestEvents.push(events[i]);
      const evOut = this.pendingGuestEvents.splice(0, this.pendingGuestEvents.length);
      const snap = this.room.getSnapshot(1, evOut);

      if (this.transport === 'webrtc') {
        if (reliable || !this.guestStateDc || this.guestStateDc.readyState !== 'open') {
          this._sendGuestReliable(snap);
        } else {
          if (evOut.length > 0) this._sendGuestReliable({ t: 'ev', ev: evOut });
          try { this.guestStateDc.send(JSON.stringify(this.room.getSnapshot(1, []))); } catch {}
        }
      } else if (this.transport === 'relay') {
        this._hostPushRelay({ seq: ++this.relayH2cSeq, snap });
      }
    }

    _sendGuestReliable(obj) {
      if (this.guestCtrlDc && this.guestCtrlDc.readyState === 'open') {
        try { this.guestCtrlDc.send(JSON.stringify(obj)); } catch {}
      }
    }

    async _hostPushRelay(payload) {
      if (!this.code || this.role !== 'host') return;
      this.relayInFlight = true;
      try {
        await rtdbReq(this.dbUrl, 'helios_rooms/' + this.code + '/h2c', 'PUT', payload);
      } catch {}
      this.relayInFlight = false;
    }

    _sendToGuest(obj) {
      if (this.transport === 'webrtc') {
        this._sendGuestReliable(obj);
      } else if (this.transport === 'relay') {
        this._hostPushRelay({ seq: ++this.relayH2cSeq, ctrl: obj });
      }
    }

    _detachGuest() {
      if (!this.room || !this.guestConnected) return;
      this.guestConnected = false;
      this.transport = 'none';
      const p1 = this.room.pilots[1];
      p1.connected = false;
      p1.input = { ix: 0, iy: 0, aim: p1.aim, held: false };
      if (this.room.mode === 'draft') {
        p1.draftDone = true;
        this.room.checkAllDraftsDone();
      }
      this.room.say(p1.name + ' DISCONNECTED');
      if (this.room.mode === 'play' && this.room.livingPilots().length === 0) {
        this.room.mode = 'over';
      }
      this._broadcastRoom(true);
      // Resume signaling poll so a new Guest or reconnecting Guest can join
      this._startHostSignalingPoll();
    }

    _attachGuest(msg) {
      if (!this.room) return;
      const room = this.room;
      const p1 = room.pilots[1];
      const isReconnect = Boolean(p1.token && typeof msg.token === 'string' && p1.token === msg.token);
      p1.connected = true;
      if (!isReconnect) {
        p1.name = sanitizeName(msg.name, 'VANGUARD-2');
        p1.token = genToken();
        if (room.mode !== 'lobby') {
          room.applyLateJoinCatchup(p1);
        }
      }
      this.guestConnected = true;
      if (room.mode === 'play') room.say(p1.name + ' JOINED THE BREACH');
      this._sendToGuest({ t: 'joined', code: this.code, slot: 1, token: p1.token, host: 0 });
      this._broadcastRoom(true);
    }

    _handleHostMsg(slot, msg) {
      if (!this.room) return;
      if (msg.t === 'ping') {
        const pong = { t: 'pong', ts: typeof msg.ts === 'number' ? msg.ts : performance.now() };
        if (slot === 0) this._emit(pong);
        else this._sendToGuest(pong);
        return;
      }
      if (slot === 1 && msg.t === 'join') {
        this._attachGuest(msg);
        return;
      }
      if (slot === 1 && msg.t === 'leave') {
        this._detachGuest();
        return;
      }
      const room = this.room;
      const p = room.pilots[slot];
      if (!p || !p.connected) return;
      room.lastActivity = Date.now();

      if (msg.t === 'in') {
        p.input.ix = Number.isFinite(msg.ix) ? Math.max(-1, Math.min(1, msg.ix)) : 0;
        p.input.iy = Number.isFinite(msg.iy) ? Math.max(-1, Math.min(1, msg.iy)) : 0;
        if (Number.isFinite(msg.aim)) p.input.aim = msg.aim;
        p.input.held = Boolean(msg.held);
        return;
      }

      if (msg.t === 'act') {
        if (msg.a === 'dash') room.dash(slot);
        else if (msg.a === 'overdrive') room.triggerOverdrive(slot);
        else if (msg.a === 'draft_pick') {
          room.pickDraft(slot, Number.isInteger(msg.i) ? msg.i : -1);
          this._broadcastRoom(true);
        } else if (msg.a === 'draft_kind') {
          room.setDraftKind(slot, msg.kind);
          this._broadcastRoom(true);
        } else if (msg.a === 'draft_skip') {
          room.skipDraft(slot);
          this._broadcastRoom(true);
        } else if (msg.a === 'reroll') {
          room.rerollDraft(slot);
          this._broadcastRoom(true);
        } else if (msg.a === 'banish') {
          room.banishDraft(slot, Number.isInteger(msg.i) ? msg.i : -1);
          this._broadcastRoom(true);
        } else if (msg.a === 'banish_all') {
          room.banishAllDraft(slot);
          this._broadcastRoom(true);
        } else if (msg.a === 'start') {
          if (slot === room.hostSlot && (room.mode === 'lobby' || room.mode === 'over')) {
            room.startRun();
            this._broadcastRoom(true);
          }
        } else if (msg.a === 'lobby') {
          if (slot === room.hostSlot) {
            room.mode = 'lobby';
            this._broadcastRoom(true);
          }
        }
      }
    }

    async _hostPollSignaling() {
      if (!this.code || this.role !== 'host') return;
      if (this.guestConnected && this.transport === 'webrtc') return;
      try {
        // 1. Check incoming Guest WebRTC offer
        const req = await rtdbReq(this.dbUrl, 'helios_rooms/' + this.code + '/joinReq', 'GET');
        if (req && req.id && req.id !== this.handledJoinId && req.offer) {
          this.handledJoinId = req.id;
          this._hostAcceptOffer(req);
        }

        // 2. Check if Guest requested RTDB Relay fallback (firewall/NAT)
        if (!this.guestConnected || this.transport !== 'webrtc') {
          const rreq = await rtdbReq(this.dbUrl, 'helios_rooms/' + this.code + '/relayReq', 'GET');
          if (rreq && rreq.id && rreq.id !== this.handledRelayId && this.transport !== 'relay') {
            this.handledRelayId = rreq.id;
            this.transport = 'relay';
            this.relayLastC2hSeq = 0;
            this._attachGuest(rreq);
            // Switch host polling faster while in relay mode
            if (this.pollTimer) {
              clearInterval(this.pollTimer);
              this.pollTimer = setInterval(() => this._hostPollRelay(), 65);
            }
          }
        }
      } catch {}
    }

    async _hostPollRelay() {
      if (!this.code || this.role !== 'host' || this.transport !== 'relay') return;
      if (this.hostRelayRecvBusy) return;
      this.hostRelayRecvBusy = true;
      try {
        const pkt = await rtdbReq(this.dbUrl, 'helios_rooms/' + this.code + '/c2h', 'GET');
        if (pkt && typeof pkt.seq === 'number' && pkt.seq > this.relayLastC2hSeq) {
          this.relayLastC2hSeq = pkt.seq;
          if (pkt.in) this._handleHostMsg(1, pkt.in);
          if (Array.isArray(pkt.msgs)) {
            for (const m of pkt.msgs) this._handleHostMsg(1, m);
          }
        }
      } catch {}
      this.hostRelayRecvBusy = false;
    }

    async _hostAcceptOffer(req) {
      if (this.guestStateDc) { try { this.guestStateDc.close(); } catch {} this.guestStateDc = null; }
      if (this.guestCtrlDc) { try { this.guestCtrlDc.close(); } catch {} this.guestCtrlDc = null; }
      if (this.guestPc) { try { this.guestPc.close(); } catch {} this.guestPc = null; }

      if (typeof RTCPeerConnection === 'undefined') return;
      const pc = new RTCPeerConnection(ICE_CONFIG);
      this.guestPc = pc;

      pc.ondatachannel = ev => {
        const dc = ev.channel;
        if (dc.label === 'helios-state') {
          this.guestStateDc = dc;
          dc.onmessage = e => {
            let m;
            try { m = JSON.parse(e.data); } catch { return; }
            if (m && m.t) this._handleHostMsg(1, m);
          };
          return;
        }
        // 'helios-ctrl' (or legacy 'helios-coop')
        this.guestCtrlDc = dc;
        dc.onopen = () => {
          this.transport = 'webrtc';
          // Stop RTDB polling once WebRTC P2P is active (zero wasted HTTP calls mid-match!)
          if (this.pollTimer) {
            clearInterval(this.pollTimer);
            this.pollTimer = null;
          }
        };
        dc.onmessage = e => {
          let m;
          try { m = JSON.parse(e.data); } catch { return; }
          if (m && m.t) this._handleHostMsg(1, m);
        };
        dc.onclose = () => {
          if (this.guestCtrlDc === dc && this.transport === 'webrtc') {
            this._detachGuest();
          }
        };
      };

      pc.onconnectionstatechange = () => {
        if ((pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') && this.guestPc === pc && this.transport === 'webrtc') {
          this._detachGuest();
        }
      };

      try {
        await pc.setRemoteDescription(req.offer);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await waitIceGather(pc, 2200);
        if (this.role !== 'host' || this.guestPc !== pc) return;
        await rtdbReq(this.dbUrl, 'helios_rooms/' + this.code + '/answer', 'PUT', {
          id: req.id,
          answer: { type: pc.localDescription.type, sdp: pc.localDescription.sdp },
          ts: Date.now()
        });
      } catch {}
    }

    // =========================================================================
    // GUEST MODE (Dual WebRTC P2P DataChannels -> automatic RTDB Relay fallback)
    // =========================================================================
    async _startGuest(msg) {
      this._cleanup();
      const code = sanitizeCode(msg.code);
      if (code.length < 4) {
        this._emitErr('BAD_CODE', 'Enter a 4-character room code.');
        return;
      }

      let meta;
      try {
        meta = await rtdbReq(this.dbUrl, 'helios_rooms/' + code + '/meta', 'GET');
      } catch (e) {
        if (e && (e.status === 404 || e.status === 401 || e.status === 403)) {
          this._emitErr('RTDB_SETUP', 'Enable Firebase Realtime Database in Firebase Console to join online co-op.');
        } else {
          this._emitErr('NET_ERR', 'Could not reach Firebase signaling server.');
        }
        return;
      }

      if (!meta || !meta.created || Date.now() - meta.created > ROOM_TTL_MS) {
        this._emitErr('ROOM_NOT_FOUND', 'Room "' + code + '" not found.');
        return;
      }

      this.role = 'guest';
      this.code = code;
      this.guestJoinId = genToken().slice(0, 12);
      this.joinPayload = {
        t: 'join',
        code,
        name: sanitizeName(msg.name, 'VANGUARD-2'),
        token: typeof msg.token === 'string' ? msg.token : ''
      };

      if (typeof RTCPeerConnection === 'undefined') {
        this._guestSwitchToRelay();
        return;
      }

      try {
        const pc = new RTCPeerConnection(ICE_CONFIG);
        this.pc = pc;
        // Reliable ordered channel for discrete events, drafts, actions, joins
        const ctrlDc = pc.createDataChannel('helios-ctrl', { ordered: true });
        // Unreliable unordered channel for 30Hz snapshots & 60Hz inputs (no HoL blocking!)
        const stateDc = pc.createDataChannel('helios-state', { ordered: false, maxRetransmits: 0 });
        this.ctrlDc = ctrlDc;
        this.stateDc = stateDc;

        ctrlDc.onopen = () => {
          if (this.guestFallbackTimer) { clearTimeout(this.guestFallbackTimer); this.guestFallbackTimer = null; }
          if (this.guestPollTimer) { clearInterval(this.guestPollTimer); this.guestPollTimer = null; }
          this.transport = 'webrtc';
          try { ctrlDc.send(JSON.stringify(this.joinPayload)); } catch {}
        };

        const forwardMsg = e => {
          if (this.onmessage) this.onmessage({ data: e.data });
        };
        ctrlDc.onmessage = forwardMsg;
        stateDc.onmessage = forwardMsg;

        ctrlDc.onclose = () => {
          if (this.transport === 'webrtc') {
            this.close();
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await waitIceGather(pc, 2200);
        if (this.role !== 'guest' || this.pc !== pc) return;

        await rtdbReq(this.dbUrl, 'helios_rooms/' + code + '/joinReq', 'PUT', {
          id: this.guestJoinId,
          name: this.joinPayload.name,
          token: this.joinPayload.token,
          offer: { type: pc.localDescription.type, sdp: pc.localDescription.sdp },
          ts: Date.now()
        });

        // Poll for Host's SDP Answer
        let tries = 0;
        this.guestPollTimer = setInterval(async () => {
          if (this.role !== 'guest' || this.transport !== 'none') return;
          if (++tries > 24) {
            clearInterval(this.guestPollTimer);
            this.guestPollTimer = null;
            this._emitErr('TIMEOUT', 'Host did not respond. Verify room code "' + code + '".');
            return;
          }
          try {
            const ans = await rtdbReq(this.dbUrl, 'helios_rooms/' + code + '/answer', 'GET');
            if (ans && ans.id === this.guestJoinId && ans.answer && pc.signalingState === 'have-local-offer') {
              clearInterval(this.guestPollTimer);
              this.guestPollTimer = null;
              await pc.setRemoteDescription(ans.answer);
              // Give WebRTC 4.5s to establish P2P; if blocked by strict NAT, fall back to RTDB relay!
              this.guestFallbackTimer = setTimeout(() => {
                if (this.role === 'guest' && this.transport === 'none') {
                  this._guestSwitchToRelay();
                }
              }, 4500);
            }
          } catch {}
        }, 450);
      } catch {
        this._guestSwitchToRelay();
      }
    }

    async _guestSwitchToRelay() {
      if (this.role !== 'guest' || !this.code) return;
      if (this.stateDc) { try { this.stateDc.close(); } catch {} this.stateDc = null; }
      if (this.ctrlDc) { try { this.ctrlDc.close(); } catch {} this.ctrlDc = null; }
      if (this.pc) { try { this.pc.close(); } catch {} this.pc = null; }
      this.transport = 'relay';
      this.guestC2hSeq = 0;
      this.guestLastH2cSeq = 0;
      try {
        await rtdbReq(this.dbUrl, 'helios_rooms/' + this.code + '/relayReq', 'PUT', {
          id: this.guestJoinId,
          name: this.joinPayload.name,
          token: this.joinPayload.token,
          mode: 'relay',
          ts: Date.now()
        });
      } catch {
        this._emitErr('NET_ERR', 'Relay fallback failed.');
        return;
      }

      this.guestRelayTimer = setInterval(() => this._guestRelayPump(), 65);
    }

    _guestSend(msg) {
      if (this.transport === 'webrtc') {
        // Send high-frequency movement inputs on unordered state channel for minimum latency
        if (msg.t === 'in' && this.stateDc && this.stateDc.readyState === 'open') {
          try { this.stateDc.send(JSON.stringify(msg)); } catch {}
        } else if (this.ctrlDc && this.ctrlDc.readyState === 'open') {
          try { this.ctrlDc.send(JSON.stringify(msg)); } catch {}
        }
      } else if (this.transport === 'relay') {
        if (msg.t === 'in') this.guestLatestIn = msg;
        else if (msg.t === 'ping') {
          this._emit({ t: 'pong', ts: msg.ts });
        } else {
          this.guestPendingOut.push(msg);
        }
      }
    }

    async _guestRelayPump() {
      if (this.role !== 'guest' || this.transport !== 'relay' || !this.code) return;
      if (!this.guestSendBusy && (this.guestLatestIn || this.guestPendingOut.length > 0)) {
        this.guestSendBusy = true;
        const pkt = {
          seq: ++this.guestC2hSeq,
          in: this.guestLatestIn || null,
          msgs: this.guestPendingOut.splice(0, this.guestPendingOut.length)
        };
        this.guestLatestIn = null;
        try {
          await rtdbReq(this.dbUrl, 'helios_rooms/' + this.code + '/c2h', 'PUT', pkt);
        } catch {}
        this.guestSendBusy = false;
      }
      if (!this.guestRecvBusy) {
        this.guestRecvBusy = true;
        try {
          const pkt = await rtdbReq(this.dbUrl, 'helios_rooms/' + this.code + '/h2c', 'GET');
          if (pkt && typeof pkt.seq === 'number' && pkt.seq > this.guestLastH2cSeq) {
            this.guestLastH2cSeq = pkt.seq;
            if (pkt.ctrl) this._emit(pkt.ctrl);
            if (pkt.snap) this._emit(pkt.snap);
          }
        } catch {}
        this.guestRecvBusy = false;
      }
    }
  }

  const exported = {
    DEFAULT_DB_URL,
    FirebaseCoopSocket,
    createSocket: dbUrl => new FirebaseCoopSocket(dbUrl || DEFAULT_DB_URL)
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  if (root) {
    root.HeliosFirebaseCoop = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
