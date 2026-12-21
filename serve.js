// Static Arcade Server + Authoritative WebSocket Co-op Server for Helios Breach.
// Run with: node serve.js
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const { CoopRoom } = require('./games/helios-breach/coop-engine.js');

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const ROOT = path.resolve(__dirname);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
};

const MAX_ROOMS = 64;
const ROOM_IDLE_MS = 15 * 60 * 1000;
const EMPTY_GRACE_MS = 60 * 1000;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const rooms = new Map(); // code -> { room: CoopRoom, sockets: [ws|null, ws|null], emptySince: number|null }

function genCode() {
  for (let tries = 0; tries < 64; tries++) {
    const bytes = crypto.randomBytes(4);
    let out = '';
    for (let i = 0; i < 4; i++) out += CODE_CHARS[bytes[i] % CODE_CHARS.length];
    if (!rooms.has(out)) return out;
  }
  return null;
}

function genToken() {
  return crypto.randomBytes(16).toString('hex');
}

function sanitizeName(raw, fallback) {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[^A-Za-z0-9 _-]/g, '').trim().slice(0, 14);
  return cleaned || fallback;
}

function sanitizeCode(raw) {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function safeSend(ws, obj) {
  if (ws && ws.readyState === 1) {
    try { ws.send(JSON.stringify(obj)); } catch {}
  }
}

function broadcastRoom(entry) {
  const events = entry.room.events.splice(0, entry.room.events.length);
  for (let slot = 0; slot < 2; slot++) {
    const ws = entry.sockets[slot];
    if (ws && ws.readyState === 1) {
      safeSend(ws, entry.room.getSnapshot(slot, events));
    }
  }
}

function detachSocket(ws) {
  const meta = ws._coop;
  if (!meta) return;
  ws._coop = null;
  const entry = rooms.get(meta.code);
  if (!entry) return;
  if (entry.sockets[meta.slot] === ws) {
    entry.sockets[meta.slot] = null;
    const p = entry.room.pilots[meta.slot];
    p.connected = false;
    p.input = { ix: 0, iy: 0, aim: p.aim, held: false };
    if (entry.room.mode === 'draft') {
      p.draftDone = true;
      entry.room.checkAllDraftsDone();
    }
    const otherSlot = meta.slot === 0 ? 1 : 0;
    if (entry.sockets[otherSlot]) {
      if (entry.room.hostSlot === meta.slot) entry.room.hostSlot = otherSlot;
      entry.room.say(`${p.name} DISCONNECTED`);
      if (entry.room.mode === 'play' && entry.room.livingPilots().length === 0) {
        entry.room.mode = 'over';
      }
      broadcastRoom(entry);
    } else {
      entry.emptySince = Date.now();
    }
  }
}

const server = http.createServer((req, res) => {
  let urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/api/coop/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
    return;
  }
  try {
    urlPath = decodeURIComponent(urlPath);
  } catch {
    res.writeHead(400);
    res.end('Bad request');
    return;
  }
  // Block hidden dotfiles and server internals from static download
  const segments = urlPath.split('/').filter(Boolean);
  if (segments.some(s => s.startsWith('.')) || segments[0] === 'node_modules' || urlPath === '/serve.js' || urlPath === '/package.json' || urlPath === '/package-lock.json') {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  let filePath = path.resolve(ROOT, '.' + (urlPath === '/' ? '/index.html' : urlPath));
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    if (!urlPath.endsWith('/')) {
      res.writeHead(301, { Location: urlPath + '/' });
      res.end();
      return;
    }
    filePath = path.join(filePath, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

const wss = new WebSocketServer({
  server,
  path: '/ws/helios-coop',
  maxPayload: 4096
});

wss.on('connection', ws => {
  ws._coop = null;
  ws._msgCount = 0;
  ws._msgWindow = Date.now();
  ws.isAlive = true;

  ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', raw => {
    const now = Date.now();
    if (now - ws._msgWindow > 1000) {
      ws._msgWindow = now;
      ws._msgCount = 0;
    }
    if (++ws._msgCount > 160) return; // drop spam frames gracefully while allowing 60Hz inputs

    let msg;
    try {
      msg = JSON.parse(typeof raw === 'string' ? raw : raw.toString('utf8'));
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;

    if (msg.t === 'ping') {
      safeSend(ws, { t: 'pong', ts: typeof msg.ts === 'number' ? msg.ts : now });
      return;
    }

    if (msg.t === 'create') {
      detachSocket(ws);
      if (rooms.size >= MAX_ROOMS) {
        safeSend(ws, { t: 'err', code: 'SERVER_FULL', msg: 'All co-op rooms are currently full.' });
        return;
      }
      const code = genCode();
      if (!code) {
        safeSend(ws, { t: 'err', code: 'SERVER_FULL', msg: 'Unable to allocate room code.' });
        return;
      }
      const room = new CoopRoom(code);
      const p0 = room.pilots[0];
      p0.connected = true;
      p0.name = sanitizeName(msg.name, 'VANGUARD-1');
      p0.token = genToken();
      room.hostSlot = 0;
      const entry = { room, sockets: [ws, null], emptySince: null };
      rooms.set(code, entry);
      ws._coop = { code, slot: 0 };
      safeSend(ws, { t: 'joined', code, slot: 0, token: p0.token, host: 0 });
      broadcastRoom(entry);
      return;
    }

    if (msg.t === 'join') {
      detachSocket(ws);
      const code = sanitizeCode(msg.code);
      const entry = rooms.get(code);
      if (!entry) {
        safeSend(ws, { t: 'err', code: 'ROOM_NOT_FOUND', msg: `Room "${code || '----'}" not found.` });
        return;
      }
      const room = entry.room;
      room.lastActivity = now;
      entry.emptySince = null;

      // Check reconnect token first
      let slot = -1;
      if (typeof msg.token === 'string' && msg.token.length >= 16) {
        for (let i = 0; i < 2; i++) {
          if (room.pilots[i].token && room.pilots[i].token === msg.token && !entry.sockets[i]) {
            slot = i;
            break;
          }
        }
      }
      if (slot === -1) {
        if (!entry.sockets[0] && !room.pilots[0].connected) slot = 0;
        else if (!entry.sockets[1] && !room.pilots[1].connected) slot = 1;
      }
      if (slot === -1) {
        safeSend(ws, { t: 'err', code: 'ROOM_FULL', msg: `Room ${code} already has 2 pilots.` });
        return;
      }
      const p = room.pilots[slot];
      const isReconnect = Boolean(p.token && typeof msg.token === 'string' && p.token === msg.token);
      p.connected = true;
      if (!isReconnect) {
        p.name = sanitizeName(msg.name, slot === 0 ? 'VANGUARD-1' : 'VANGUARD-2');
        p.token = genToken();
        if (room.mode !== 'lobby') {
          room.applyLateJoinCatchup(p);
        }
      }
      entry.sockets[slot] = ws;
      ws._coop = { code, slot };
      if (!entry.sockets[room.hostSlot]) room.hostSlot = slot;
      if (room.mode === 'play') room.say(`${p.name} JOINED THE BREACH`);
      safeSend(ws, { t: 'joined', code, slot, token: p.token, host: room.hostSlot });
      broadcastRoom(entry);
      return;
    }

    if (msg.t === 'leave') {
      detachSocket(ws);
      safeSend(ws, { t: 'left' });
      return;
    }

    const meta = ws._coop;
    if (!meta) return;
    const entry = rooms.get(meta.code);
    if (!entry) return;
    const room = entry.room;
    const p = room.pilots[meta.slot];
    if (!p || !p.connected) return;
    room.lastActivity = now;

    if (msg.t === 'in') {
      const ix = Number.isFinite(msg.ix) ? Math.max(-1, Math.min(1, msg.ix)) : 0;
      const iy = Number.isFinite(msg.iy) ? Math.max(-1, Math.min(1, msg.iy)) : 0;
      const aim = Number.isFinite(msg.aim) ? msg.aim : p.aim;
      p.input.ix = ix;
      p.input.iy = iy;
      p.input.aim = aim;
      p.input.held = Boolean(msg.held);
      return;
    }

    if (msg.t === 'act') {
      if (msg.a === 'dash') {
        room.dash(meta.slot);
      } else if (msg.a === 'overdrive') {
        room.triggerOverdrive(meta.slot);
      } else if (msg.a === 'draft_pick') {
        const idx = Number.isInteger(msg.i) ? msg.i : -1;
        room.pickDraft(meta.slot, idx);
        broadcastRoom(entry);
      } else if (msg.a === 'draft_kind') {
        room.setDraftKind(meta.slot, msg.kind);
        broadcastRoom(entry);
      } else if (msg.a === 'draft_skip') {
        room.skipDraft(meta.slot);
        broadcastRoom(entry);
      } else if (msg.a === 'reroll') {
        room.rerollDraft(meta.slot);
        broadcastRoom(entry);
      } else if (msg.a === 'banish') {
        room.banishDraft(meta.slot, Number.isInteger(msg.i) ? msg.i : -1);
        broadcastRoom(entry);
      } else if (msg.a === 'banish_all') {
        room.banishAllDraft(meta.slot);
        broadcastRoom(entry);
      } else if (msg.a === 'start') {
        if (meta.slot === room.hostSlot && (room.mode === 'lobby' || room.mode === 'over')) {
          room.startRun();
          broadcastRoom(entry);
        }
      } else if (msg.a === 'lobby') {
        if (meta.slot === room.hostSlot) {
          room.mode = 'lobby';
          broadcastRoom(entry);
        }
      }
    }
  });

  ws.on('close', () => detachSocket(ws));
  ws.on('error', () => detachSocket(ws));
});

function maxDraftCount(room) {
  return Math.max(room.pilots[0].draftCount, room.pilots[1].draftCount);
}

// Authoritative 60Hz physics + steady 30Hz snapshot broadcast loop
let lastStep = Date.now();
let snapAccum = 0;
const SNAP_INTERVAL = 1 / 30;
setInterval(() => {
  const now = Date.now();
  const dt = Math.min(0.04, Math.max(0.001, (now - lastStep) / 1000));
  lastStep = now;
  snapAccum += dt;
  const doSnap = snapAccum >= SNAP_INTERVAL;
  if (doSnap) snapAccum = Math.min(snapAccum - SNAP_INTERVAL, SNAP_INTERVAL);

  for (const [code, entry] of rooms.entries()) {
    if (entry.emptySince && now - entry.emptySince > EMPTY_GRACE_MS) {
      rooms.delete(code);
      continue;
    }
    if (now - entry.room.lastActivity > ROOM_IDLE_MS) {
      for (const s of entry.sockets) if (s) try { s.close(); } catch {}
      rooms.delete(code);
      continue;
    }
    const prevMode = entry.room.mode;
    if (entry.room.mode === 'play') {
      entry.room.step(dt);
    }
    const modeChanged = entry.room.mode !== prevMode;
    if (modeChanged || (doSnap && entry.room.mode === 'play') || (entry.room.mode !== 'play' && entry.room.events.length > 0)) {
      broadcastRoom(entry);
    }
  }
}, 16);

// WebSocket keepalive ping every 25s
setInterval(() => {
  wss.clients.forEach(ws => {
    if (ws.isAlive === false) return ws.terminate();
    ws.isAlive = false;
    try { ws.ping(); } catch {}
  });
}, 25000);

server.listen(PORT, HOST, () => {
  console.log(`Custom Prototype Arcade + Helios Co-op WS running at http://${HOST}:${PORT}`);
});

