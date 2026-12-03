const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage, globalShortcut, session, desktopCapturer, dialog, net, shell, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');
const native = require('./native');

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');

/* ------------------------------------------------------------------ settings */
const DEF = {
  vis: { enabled: true, style: 'Bars', look: 0, theme: 'Nebula', accent: null, density: 0.5, backdrop: 0, glow: 0.6,
    scale: 1, speed: 1, thick: 1, reflection: 0.16, feather: 1, artGlowAmount: 0.55,
    nowPlaying: true, lyrics: true, layout: 'Compact', artGlow: true, seekBar: true, placement: 'wallpaper', bounds: null, opacity: 1, lock: false, banner: false },
  clock: { enabled: false, style: 'Digital', font: 'Segoe UI', size: 84, weight: 300, spacing: 0, opacity: 1, color: 'theme',
    solid: '#ffffff', solid2: '#a78bfa', h24: true, seconds: true, date: 'long', shadow: true, glow: true, placement: 'wallpaper', bounds: null, lock: false },
  lyrics: { enabled: true, style: 'Line', size: 15, fullSize: 28, opacity: 1, offset: 0, songOffset: 0 },
  stage: { enabled: false, style: 'Fisheye', placement: 'wallpaper', bounds: null, lock: false, size: 1, font: 'Segoe UI',
    textColor: '#ffffff', highlight: '#ff4d8d', secondary: '#7d7d8c', matchCover: true, dim: 0, opacity: 1, demoWhenIdle: true },
  audio: { device: 'auto', sens: 1.3, smooth: 0.75, bassBoost: 1, trebleBoost: 1 },
  system: { launch: false, fps: 60, pauseCovered: true, hoverMove: true },
  spotify: { clientId: '' },
  remote: { enabled: false, port: 43822, token: '', style: 'Vinyl', mutePC: true },
  full: { style: 'Ring', colors: 'album', blur: 70, brightness: 0.7, ripple: 1, coverSize: 1, drift: 1 },
  pro: {
    environment: { enabled: false, scene: 'Auto', intensity: 1, speed: 1, opacity: 1, size: 1 },
    living: { enabled: false, image: null, swell: 1, bloom: 1, sway: 1 },
    albumBackdrop: { enabled: false, blur: 80, brightness: 0.75, drift: 1, saturation: 1.4 },
    screenGlow: { enabled: false, style: 'Rim', intensity: 1, width: 1, speed: 1, displays: 'all',
      rim: { colorMode: 'album', primary: '#ff4d8d', secondary: '#7c5cff', ratio: 0.6, animation: 'music', thickness: 0.5, glow: 0.6 } },
    span: false,
    fluid: { enabled: false, kind: 'Liquid', amount: 1, react: 1, mouse: 1, damping: 0.985, gravity: 1, placement: 'wallpaper', bounds: null, lock: false },
    moodSync: false,
    cards: {
      now: { enabled: false, glass: true, opacity: 1, look: 'Card', spin: true, history: true, placement: 'wallpaper', bounds: null, lock: false },
      stats: { enabled: false, glass: true, opacity: 1, placement: 'wallpaper', bounds: null, lock: false },
      calendar: { enabled: false, glass: true, opacity: 1, placement: 'wallpaper', bounds: null, lock: false },
      weather: { enabled: false, glass: true, opacity: 1, city: 'Taipei', placement: 'wallpaper', bounds: null, lock: false },
      sysmon: { enabled: false, glass: true, opacity: 1, look: 'Meters', placement: 'wallpaper', bounds: null, lock: false },
    },
    trail: { enabled: false, kind: 'Ribbon', length: 1, width: 1, amount: 1, opacity: 1 },
    profiles: [],
    activeProfile: null,
  },
};
const clone = (o) => JSON.parse(JSON.stringify(o));
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
function deepMerge(a, b) {
  for (const k of Object.keys(b || {})) {
    if (isObj(b[k]) && isObj(a[k])) deepMerge(a[k], b[k]);
    else a[k] = b[k];
  }
  return a;
}
const USER = app.getPath('userData');
const SETTINGS_FILE = path.join(USER, 'settings.json');
const STATS_FILE = path.join(USER, 'stats.json');
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
let S = deepMerge(clone(DEF), readJSON(SETTINGS_FILE, {}));
const firstRun = !fs.existsSync(SETTINGS_FILE);
let saveT;
function save() { clearTimeout(saveT); saveT = setTimeout(() => { fs.mkdirSync(USER, { recursive: true }); fs.writeFileSync(SETTINGS_FILE, JSON.stringify(S, null, 1)); }, 300); }

/* ------------------------------------------------------------------ state */
const wins = new Map();
let audioWin = null, tray = null;
let media = { title: '', artist: '', album: '', status: 'none', position: 0, duration: 0, cover: '', updated: 0 };
let lyrics = { key: '', lines: [] };
let stats = readJSON(STATS_FILE, { total: 0, days: {}, tracks: {} });
let weather = null, sys = null, audioStatus = { status: 'starting', devices: [] };
let covered = false, fgExe = '', hiddenAll = false, editMode = false;

function broadcast(ch, data, filter) {
  for (const w of wins.values()) {
    if (w.isDestroyed() || !w._wvReady) continue;
    if (filter && !filter(w)) continue;
    w.webContents.send(ch, data);
  }
  if (ch === 'media' || ch === 'lyrics' || ch === 'spotify' || ch === 'settings') rmRelay(ch, data);
}
const snapshot = () => ({ settings: S, media, lyrics, stats: statsSummary(), weather, sys, covered, editMode, nativeOk: native.ok, audioStatus, spotify: spState, displays: screen.getAllDisplays().length });

/* ------------------------------------------------------------------ windows */
const WIDGETS = {
  vis: { page: 'widget.html', cfg: () => S.vis, size: [440, 300] },
  clock: { page: 'clock.html', cfg: () => S.clock, size: [460, 190] },
  'card-now': { page: 'cards.html', q: { type: 'now' }, cfg: () => S.pro.cards.now, size: [400, 150] },
  'card-stats': { page: 'cards.html', q: { type: 'stats' }, cfg: () => S.pro.cards.stats, size: [320, 250] },
  'card-calendar': { page: 'cards.html', q: { type: 'calendar' }, cfg: () => S.pro.cards.calendar, size: [300, 290] },
  'card-weather': { page: 'cards.html', q: { type: 'weather' }, cfg: () => S.pro.cards.weather, size: [300, 190] },
  'card-sysmon': { page: 'cards.html', q: { type: 'sysmon' }, cfg: () => S.pro.cards.sysmon, size: [340, 210] },
  fluid: { page: 'fluid.html', cfg: () => S.pro.fluid, size: [520, 340], cursor: true },
  stage: { page: 'stage.html', cfg: () => S.stage, size: [900, 380] },
};
function baseWin(opts) {
  return new BrowserWindow({
    show: false, frame: false, transparent: true, backgroundColor: '#00000000', skipTaskbar: true, resizable: false,
    hasShadow: false, title: 'Wavelet', ...opts,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, contextIsolation: true },
  });
}
function load(w, page, query) {
  w.webContents.on('did-finish-load', () => { w._wvReady = true; });
  w.loadFile(path.join(__dirname, 'src', page), { query });
}
const virtualBounds = () => {
  const ds = screen.getAllDisplays().map((d) => d.bounds);
  const x = Math.min(...ds.map((b) => b.x)), y = Math.min(...ds.map((b) => b.y));
  return { x, y, width: Math.max(...ds.map((b) => b.x + b.width)) - x, height: Math.max(...ds.map((b) => b.y + b.height)) - y };
};
// Default spots: visualizer top-right, clock top-centre, cards/fluid packed in columns
// from the right edge leftwards (desktop icons usually live on the left), always inside the work area.
function defaultBounds(name, [w, h]) {
  const wa = screen.getPrimaryDisplay().workArea, m = 24;
  if (name === 'vis') return { x: wa.x + wa.width - w - m, y: wa.y + m, width: w, height: h };
  if (name === 'clock') return { x: wa.x + Math.round((wa.width - w) / 2), y: wa.y + 40, width: w, height: h };
  if (name === 'stage') return { x: wa.x + Math.round((wa.width - w) / 2), y: wa.y + Math.round(wa.height * 0.42), width: w, height: h };
  const order = Object.keys(WIDGETS).filter((k) => !['vis', 'clock', 'stage'].includes(k));
  let x = wa.x + wa.width - m, y = wa.y + m + WIDGETS.vis.size[1] + 16, colW = 0;
  for (const k of order) {
    const [cw, ch] = WIDGETS[k].size;
    if (y + ch > wa.y + wa.height - m) { x -= colW + 16; y = wa.y + m + WIDGETS.vis.size[1] + 16; colW = 0; }
    if (k === name) return { x: x - cw, y, width: cw, height: ch };
    y += ch + 16; colW = Math.max(colW, cw);
  }
  return { x: wa.x + m, y: wa.y + m, width: w, height: h };
}
function widgetBounds(name) {
  const spec = WIDGETS[name], c = spec.cfg();
  if (name === 'vis' && c.banner) {
    const d = screen.getPrimaryDisplay().workArea, h = Math.min(320, Math.round(d.height * 0.3));
    return { x: d.x, y: d.y + d.height - h, width: d.width, height: h };
  }
  if (!c.bounds) { c.bounds = defaultBounds(name, spec.size); save(); }
  return c.bounds;
}
// SetWindowPos inside the wallpaper host takes physical pixels.
const toHost = (w, b) => screen.dipToScreenRect(w, b);
function showOnWallpaper(w, b) {
  w.setIgnoreMouseEvents(true);
  w.showInactive();
  w._wvEmbedded = native.embed(w, toHost(w,b));
  if (!w._wvEmbedded) { w.setAlwaysOnTop(false); w.blur(); }
}
function placeWidget(name) {
  const spec = WIDGETS[name], c = spec.cfg();
  let w = wins.get(name);
  if (!c.enabled || hiddenAll) { if (w) { w.destroy(); wins.delete(name); } return; }
  const mode = editMode && !c.lock ? 'edit' : c.placement;
  const b = widgetBounds(name);
  if (w && w._wvMode !== mode) { w.destroy(); wins.delete(name); w = null; }
  if (!w) {
    w = baseWin({ ...b, alwaysOnTop: ['top', 'edit', 'overlay'].includes(mode), skipTaskbar: mode !== 'normal', focusable: mode !== 'wallpaper' && mode !== 'overlay' });
    Object.assign(w, { _wvMode: mode, _wvName: name, _wvCursor: !!spec.cursor, _wvWallpaper: mode === 'wallpaper', _wvBounds: b });
    load(w, spec.page, { name, mode, ...(spec.q || {}) });
    w.once('ready-to-show', () => {
      if (mode === 'wallpaper') showOnWallpaper(w, b);
      else {
        if (mode === 'overlay') w.setIgnoreMouseEvents(true); // floats over everything, clicks pass through
        if (mode !== 'normal') w.setAlwaysOnTop(true, 'screen-saver');
        w.showInactive();
      }
    });
    w.on('closed', () => { if (wins.get(name) === w) wins.delete(name); });
    wins.set(name, w);
  } else if (JSON.stringify(w._wvBounds) !== JSON.stringify(b)) {
    w._wvBounds = b;
    if (w._wvEmbedded) native.placeEmbedded(w, toHost(w,b));
    else w.setBounds(b);
  }
}
/* ---------- hover-lift: widgets on the wallpaper become draggable when the mouse is over them ---------- */
function saveBounds(w, b) {
  const spec = WIDGETS[w._wvName]; if (!spec) return;
  const c = spec.cfg(); if (w._wvName === 'vis' && c.banner) return;
  c.bounds = b; w._wvBounds = b; save();
}
const ownSet = () => new Set([...wins.values()].filter((w) => !w.isDestroyed()).map((w) => native.hwndOf(w)));
function lift(w) {
  native.unembed(w);
  w._wvEmbedded = false; w._wvLifted = true; w._wvOut = 0;
  w.setBounds(w._wvBounds);
  w.setIgnoreMouseEvents(false);
  w.moveTop();
  w.webContents.send('lift', true);
}
function drop(w) {
  w._wvLifted = false;
  w.webContents.send('lift', false);
  w.setIgnoreMouseEvents(true);
  saveBounds(w, w._wvBounds);
  w._wvEmbedded = native.embed(w, toHost(w, w._wvBounds));
}
setInterval(() => {
  if (!app.isReady() || !S.system.hoverMove || editMode) return;
  const p = screen.getCursorScreenPoint(), down = native.mouseDown();
  let own = null;
  for (const w of wins.values()) {
    if (w.isDestroyed() || w._wvMode !== 'wallpaper' || w._wvLayer || !WIDGETS[w._wvName]) continue;
    if (!w._wvLifted && !w._wvEmbedded) continue;
    const b = w._wvBounds;
    const inside = p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height;
    if (!w._wvLifted) {
      if (inside && !down) { own = own || ownSet(); if (native.underCursor(screen.dipToScreenPoint(p), own) === 'desktop') lift(w); }
    } else if (inside || down || w._wvDragging) w._wvOut = 0;
    else if (++w._wvOut > 8) drop(w);
  }
}, 60);
function restackWidgets() {
  for (const w of wins.values()) if (w._wvEmbedded && !w._wvLayer) native.placeEmbedded(w, toHost(w,w._wvBounds));
}
function reconcile(prefix, targets, make) {
  const want = new Set(targets.map((t) => prefix + t.id));
  for (const [k, w] of wins) if (k.startsWith(prefix) && !want.has(k)) { w.destroy(); wins.delete(k); }
  for (const t of targets) {
    const k = prefix + t.id, w = wins.get(k);
    if (w && JSON.stringify(w._wvBounds) === JSON.stringify(t.bounds)) continue;
    if (w) { w.destroy(); wins.delete(k); }
    const nw = make(t);
    nw._wvBounds = t.bounds; nw._wvName = k;
    nw.on('closed', () => { if (wins.get(k) === nw) wins.delete(k); });
    wins.set(k, nw);
  }
}
const perDisplay = () => (S.pro.span ? [{ id: 'span', bounds: virtualBounds() }] : screen.getAllDisplays().map((d) => ({ id: String(d.id), bounds: d.bounds })));
let layerFailed = false;
function syncLayers() {
  const p = S.pro, on = !layerFailed && !hiddenAll && (p.environment.enabled || p.living.enabled || p.albumBackdrop.enabled);
  reconcile('layer-', on ? perDisplay() : [], (t) => {
    const w = baseWin({ ...t.bounds, focusable: false });
    Object.assign(w, { _wvLayer: true, _wvWallpaper: true });
    load(w, 'layer.html', { id: t.id, mode: 'wallpaper' });
    w.once('ready-to-show', () => {
      showOnWallpaper(w, t.bounds);
      if (!w._wvEmbedded) { layerFailed = true; w.destroy(); return; } // a full-screen layer must never cover the desktop
      restackWidgets();
    });
    return w;
  });
}
function overlay(t, page, q) {
  const w = baseWin({ ...t.bounds, focusable: false, alwaysOnTop: true });
  load(w, page, q);
  w.once('ready-to-show', () => { w.setIgnoreMouseEvents(true); w.setAlwaysOnTop(true, 'screen-saver'); w.showInactive(); });
  return w;
}
function syncOverlays() {
  const glowOn = !hiddenAll && S.pro.screenGlow.enabled;
  const glowDisplays = S.pro.screenGlow.displays === 'primary' ? [screen.getPrimaryDisplay()] : screen.getAllDisplays();
  reconcile('glow-', glowOn ? glowDisplays.map((d) => ({ id: String(d.id), bounds: d.bounds })) : [], (t) => overlay(t, 'glow.html', { id: t.id }));
  const trailOn = !hiddenAll && S.pro.trail.enabled;
  reconcile('trail-', trailOn ? [{ id: 'all', bounds: virtualBounds() }] : [], (t) => {
    const w = overlay(t, 'trail.html', {}); w._wvCursor = true; return w;
  });
}
function openDashboard() {
  let w = wins.get('dash');
  if (w) { w.show(); w.focus(); return; }
  w = new BrowserWindow({
    width: 1080, height: 720, minWidth: 820, minHeight: 560, backgroundColor: '#0b0b12', title: 'Wavelet', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, contextIsolation: true },
  });
  load(w, 'dashboard.html', {});
  w.on('closed', () => wins.delete('dash'));
  wins.set('dash', w);
}
function toggleFullscreen() {
  const cur = wins.get('full');
  if (cur) { cur.destroy(); wins.delete('full'); return; }
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const w = new BrowserWindow({
    ...d.bounds, frame: false, fullscreen: true, backgroundColor: '#000000', skipTaskbar: false, title: 'Wavelet',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, contextIsolation: true },
  });
  load(w, 'fullscreen.html', {});
  w.on('closed', () => wins.delete('full'));
  wins.set('full', w);
}
function openStudy() {
  const cur = wins.get('study');
  if (cur && !cur.isDestroyed()) { if (cur.isMinimized()) cur.restore(); cur.show(); cur.focus(); return; }
  const w = new BrowserWindow({
    width: 1280, height: 760, minWidth: 640, minHeight: 420, backgroundColor: '#120e14', title: 'Wavelet 讀書', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, contextIsolation: true },
  });
  load(w, 'study.html', {});
  w.on('closed', () => wins.delete('study'));
  wins.set('study', w);
}
function setEdit(on) { editMode = on; syncAll(); broadcast('edit', editMode); }

/* ------------------------------------------------------------------ cursor feed */
let cursorT = null;
function syncCursor() {
  const need = [...wins.values()].some((w) => w._wvCursor);
  if (need && !cursorT) {
    cursorT = setInterval(() => {
      const p = screen.getCursorScreenPoint();
      for (const w of wins.values()) {
        if (!w._wvCursor || !w._wvReady || w.isDestroyed()) continue;
        const b = w._wvBounds || w.getBounds();
        w.webContents.send('cursor', { x: p.x - b.x, y: p.y - b.y });
      }
    }, 16);
  } else if (!need && cursorT) { clearInterval(cursorT); cursorT = null; }
}

/* ------------------------------------------------------------------ sync */
function syncAll() {
  syncLayers();
  Object.keys(WIDGETS).forEach(placeWidget);
  syncOverlays();
  syncCursor();
  syncSysmon();
  syncWeather();
  if (audioWin && !audioWin.isDestroyed()) audioWin.webContents.send('settings', S);
  try { app.setLoginItemSettings({ openAtLogin: !!S.system.launch }); } catch {}
  buildTrayMenu();
}

/* ------------------------------------------------------------------ audio */
function startAudio() {
  session.defaultSession.setDisplayMediaRequestHandler((_req, cb) => {
    desktopCapturer.getSources({ types: ['screen'] }).then((src) => cb({ video: src[0], audio: rmMuted ? 'loopbackWithMute' : 'loopback' })).catch(() => cb({}));
  });
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(['media', 'display-capture'].includes(perm)));
  audioWin = new BrowserWindow({ show: false, webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, contextIsolation: true } });
  audioWin.loadFile(path.join(__dirname, 'src', 'audio.html'));
  audioWin.webContents.on('did-finish-load', () => audioWin.webContents.send('settings', S));
}
ipcMain.on('audio:frame', (_e, f) => {
  frameCount++;
  if (frameCount % 150 === 1 && process.argv.includes('--enable-logging')) console.log('[audio] level', f.level.toFixed(3), 'bass', f.bass.toFixed(3));
  const skipWallpaper = covered && S.system.pauseCovered;
  broadcast('audio', f, (w) => !(skipWallpaper && w._wvWallpaper));
  rmAudio(f);
});
let frameCount = 0;
ipcMain.on('audio:status', (_e, s) => { audioStatus = s; console.log('[audio]', s.status, s.error || ''); broadcast('audio-status', s); });
setInterval(() => { if (process.argv.includes('--enable-logging')) console.log('[audio] frames/5s', frameCount); frameCount = 0; }, 5000);

/* ------------------------------------------------------------------ media session */
let mediaProc = null;
function startMedia() {
  mediaProc = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'media.ps1')], { windowsHide: true });
  let buf = '';
  mediaProc.stdout.setEncoding('utf8');
  mediaProc.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('{')) continue;
      try { onMedia(JSON.parse(line)); } catch {}
    }
  });
  mediaProc.on('exit', () => { mediaProc = null; if (!app._quitting) setTimeout(startMedia, 4000); });
}
// Transport commands go to the media session itself (SMTC); media keys are only a fallback.
function mediaCmd(cmd) {
  const map = { play: 'toggle', next: 'next', prev: 'prev' };
  const line = map[cmd] || cmd;
  if (mediaProc && mediaProc.stdin.writable) mediaProc.stdin.write(line + '\n');
  else if (map[cmd]) native.mediaKey(cmd);
}
function nudge(d) {
  S.lyrics.songOffset = d === 0 ? 0 : Math.round(((S.lyrics.songOffset || 0) + d) * 100) / 100;
  save(); broadcast('settings', S);
}
function onMedia(m) {
  const newTrack = !!m.newTrack;
  const cover = newTrack || m.coverUpdate ? (m.cover || '') : media.cover;
  media = { ...m, cover, updated: m.updated || Date.now(), received: Date.now() };
  delete media.newTrack; delete media.coverUpdate;
  if (newTrack && m.title) spotifySoon();
  broadcast('media', media);
  if (newTrack && S.lyrics.songOffset) { S.lyrics.songOffset = 0; save(); broadcast('settings', S); } // per-song nudge resets on the next song
  if (newTrack && m.title) fetchLyrics(media);
  if (newTrack && !m.title) { lyrics = { key: '', lines: [] }; broadcast('lyrics', lyrics); }
}

/* ------------------------------------------------------------------ Spotify (optional, for the real "up next" queue) */
// Authorization Code + PKCE with the user's own Spotify app Client ID (no secret is needed or stored).
// The refresh token is kept in userData, encrypted with the OS account key (safeStorage) when available.
const SP_PORT = 43821, SP_REDIRECT = `http://127.0.0.1:${SP_PORT}/callback`, SP_TOKEN = path.join(USER, 'spotify-token.bin');
let sp = { access: '', exp: 0, refresh: '' }, spState = { connected: false, error: '', queue: [], user: '' }, spServer = null, spTimer = null, spSoonT = null;
const spPublish = () => broadcast('spotify', spState);
function spSave() {
  try {
    const raw = JSON.stringify({ refresh: sp.refresh });
    const buf = safeStorage.isEncryptionAvailable() ? Buffer.concat([Buffer.from('E1'), safeStorage.encryptString(raw)]) : Buffer.from('P1' + raw);
    fs.mkdirSync(USER, { recursive: true }); fs.writeFileSync(SP_TOKEN, buf);
  } catch {}
}
function spLoad() {
  try {
    const b = fs.readFileSync(SP_TOKEN), tag = b.subarray(0, 2).toString();
    const raw = tag === 'E1' ? safeStorage.decryptString(b.subarray(2)) : b.subarray(2).toString();
    sp.refresh = JSON.parse(raw).refresh || '';
  } catch { sp.refresh = ''; }
}
async function spToken(form) {
  const r = await net.fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form).toString() });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error_description || j.error || 'HTTP ' + r.status);
  sp.access = j.access_token; sp.exp = Date.now() + (j.expires_in || 3600) * 1000 - 60000;
  if (j.refresh_token) { sp.refresh = j.refresh_token; spSave(); }
}
async function spApi(p) {
  if (!sp.refresh) throw new Error('not connected');
  if (!sp.access || Date.now() > sp.exp) await spToken({ grant_type: 'refresh_token', refresh_token: sp.refresh, client_id: S.spotify.clientId });
  const r = await net.fetch('https://api.spotify.com/v1' + p, { headers: { Authorization: 'Bearer ' + sp.access } });
  if (r.status === 204) return null;
  if (r.status === 401) { sp.access = ''; throw new Error('授權過期，請重新連接'); }
  if (!r.ok) throw new Error('Spotify 回應 ' + r.status);
  return r.json();
}
const spImg = (album) => { const im = (album && album.images) || []; const s = im.filter((x) => (x.width || 300) >= 64).sort((a, b) => (a.width || 0) - (b.width || 0))[0] || im[0]; return s ? s.url : ''; };
async function spPoll() {
  if (!sp.refresh || !S.spotify.clientId) return;
  try {
    const q = await spApi('/me/player/queue');
    const cur = q && q.currently_playing;
    spState = { ...spState, connected: true, error: '',
      current: cur ? { title: cur.name, artist: (cur.artists || []).map((a) => a.name).join(', '), image: spImg(cur.album) } : null,
      queue: ((q && q.queue) || []).slice(0, 8).map((t) => ({ title: t.name, artist: (t.artists || (t.show ? [t.show] : [])).map((a) => a.name).join(', '), image: spImg(t.album || t) })) };
  } catch (e) { spState = { ...spState, error: String(e.message || e) }; if (/授權過期|invalid_grant|revoked/i.test(spState.error)) { spState.connected = false; } }
  spPublish();
}
function spotifySoon() { if (!sp.refresh) return; clearTimeout(spSoonT); spSoonT = setTimeout(spPoll, 1500); }
function spStart() {
  clearInterval(spTimer); spTimer = null;
  if (sp.refresh && S.spotify.clientId) { spTimer = setInterval(spPoll, 20000); spPoll(); }
  else { spState = { connected: false, error: spState.error, queue: [], user: '' }; spPublish(); }
}
function spConnect() {
  const id = String(S.spotify.clientId || '').trim();
  if (!/^[0-9a-f]{32}$/i.test(id)) { spState = { ...spState, error: 'Client ID 應該是 32 個英數字，請從 Spotify 開發者後台複製' }; spPublish(); return false; }
  const crypto = require('crypto');
  const verifier = crypto.randomBytes(48).toString('base64url'), challenge = crypto.createHash('sha256').update(verifier).digest('base64url'), state = crypto.randomBytes(12).toString('hex');
  if (spServer) { try { spServer.close(); } catch {} }
  spServer = require('http').createServer(async (req, res) => {
    const u = new URL(req.url, SP_REDIRECT);
    if (u.pathname !== '/callback') { res.writeHead(404); res.end(); return; }
    const page = (msg) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(`<body style="font-family:Segoe UI,Microsoft JhengHei;background:#0b0b12;color:#fff;display:grid;place-items:center;height:90vh"><h2>${msg}</h2></body>`); };
    try {
      if (u.searchParams.get('state') !== state) throw new Error('狀態不符，請重新按「連接」');
      if (u.searchParams.get('error')) throw new Error('你取消了授權');
      await spToken({ grant_type: 'authorization_code', code: u.searchParams.get('code'), redirect_uri: SP_REDIRECT, client_id: id, code_verifier: verifier });
      try { const me = await spApi('/me'); spState.user = me && (me.display_name || me.id) || ''; } catch {}
      spState = { ...spState, connected: true, error: '' };
      page('已連接 Spotify，可以關閉這個分頁。');
      spStart();
    } catch (e) { spState = { ...spState, error: String(e.message || e) }; spPublish(); page('連接失敗：' + Wesc(String(e.message || e))); }
    setTimeout(() => { try { spServer.close(); } catch {} spServer = null; }, 500);
  });
  spServer.on('error', (e) => { spState = { ...spState, error: '無法開啟本機連接埠 ' + SP_PORT + '：' + e.code }; spPublish(); });
  spServer.listen(SP_PORT, '127.0.0.1', () => {
    shell.openExternal('https://accounts.spotify.com/authorize?' + new URLSearchParams({ client_id: id, response_type: 'code', redirect_uri: SP_REDIRECT, code_challenge_method: 'S256', code_challenge: challenge, state, scope: 'user-read-playback-state user-read-currently-playing user-modify-playback-state' }));
  });
  return true;
}
function spDisconnect() { sp = { access: '', exp: 0, refresh: '' }; try { fs.unlinkSync(SP_TOKEN); } catch {} spState = { connected: false, error: '', queue: [], user: '' }; spStart(); }
const Wesc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ------------------------------------------------------------------ iPad / phone screen over the local network */
// Opt-in. Serves one page plus a Server-Sent Events stream on the LAN. Every request must carry the
// random token from the dashboard link (?k=...), so other people on the same Wi-Fi can't watch or control.
let rmServer = null, rmClients = new Set(), rmError = '', rmLastAudio = 0, rmLastCover = null;
// iPads that turned sound on get the captured system sound as raw 16-bit stereo over a plain HTTP stream.
let rmPcm = new Set(), rmPcmRate = 48000, rmMuted = false;
function rmPcmSync() {
  const on = rmPcm.size > 0, mute = on && !!S.remote.mutePC, restart = mute !== rmMuted;
  rmMuted = mute; // read by the display-media handler when the capture restarts
  if (audioWin && !audioWin.isDestroyed()) audioWin.webContents.send('pcm', { on, restart });
  rmPublish();
}
let rmPcmChunks = 0, rmClientLog = [];
ipcMain.on('audio:pcm', (_e, m) => {
  rmPcmChunks++;
  if (m && m.r && m.r !== rmPcmRate) { // rate changed: close the streams so each iPad reconnects and reads the new rate
    rmPcmRate = m.r; for (const r of rmPcm) { try { r.end(); } catch {} }
  }
  if (!rmPcm.size || !m || !m.d || !m.d.byteLength) return;
  const b = Buffer.from(m.d.buffer, m.d.byteOffset, m.d.byteLength);
  for (const r of rmPcm) if (r.writableLength < 256 * 1024) { try { r.write(b); } catch {} } // drop audio for a stalled iPad instead of piling it up
});
const rmIPs = () => Object.values(require('os').networkInterfaces()).flat()
  .filter((a) => a && a.family === 'IPv4' && !a.internal && !/^169\.254\./.test(a.address)).map((a) => a.address);
function rmInfo() {
  return { enabled: !!S.remote.enabled, running: !!rmServer, error: rmError, clients: rmClients.size, listening: rmPcm.size, mdnsLog: rmMdnsLog,
    urls: [RM_HOST, ...rmIPs()].map((h) => `http://${h}:${S.remote.port}/?k=${S.remote.token}`) };
}
const rmPublish = () => broadcast('remote', rmInfo());
function rmWrite(res, ev, data) { try { res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`); } catch {} }
function rmSend(ev, data) { for (const r of rmClients) rmWrite(r, ev, data); }
const rmMedia = () => { const { cover, ...m } = rmSp ? rmSp.media : media; return { ...m, source: rmSp ? 'spotify' : 'pc', device: rmSp ? rmSp.device : '', now: Date.now() }; };
const rmCover = () => (rmSp ? rmSp.cover : media.cover) || '';
const rmLyrics = () => (rmSp ? rmSp.lyrics : lyrics);
function rmSendAll() { rmLastCover = rmCover(); rmSend('cover', rmLastCover); rmSend('media', rmMedia()); rmSend('lyrics', rmLyrics()); }

/* Follow Spotify when it plays on another device (the iPad's Spotify app): the iPad page then shows
   that song, its lyrics and cover instead of what the PC is playing. Polled only while a page is open. */
let rmSpSeen = null, rmSp = null, rmSpTimer = null, rmSpBusy = false, rmSpKey = '';
async function rmSpPoll() {
  if (!rmClients.size || !sp.refresh || !S.spotify.clientId || rmSpBusy) return;
  rmSpBusy = true;
  try {
    const t0 = Date.now();
    const p = await spApi('/me/player'), it = p && p.item, dev = p && p.device;
    // progress_ms is from roughly the middle of the request, so add half the round trip.
    const half = Math.min(0.5, (Date.now() - t0) / 2000);
    rmSpSeen = p ? { device: dev && dev.name, type: dev && dev.type, playing: p.is_playing, item: it && it.name } : 'nothing active';
    const away = !!(it && dev && dev.type !== 'Computer' && it.type === 'track');
    if (!away) { if (rmSp) { rmSp = null; rmSpKey = ''; rmSendAll(); } return; }
    const now = Date.now();
    const mm = { title: it.name, artist: (it.artists || []).map((a) => a.name).join(', '), album: (it.album && it.album.name) || '',
      duration: (it.duration_ms || 0) / 1000, position: (p.progress_ms || 0) / 1000 + (p.is_playing ? half : 0), status: p.is_playing ? 'Playing' : 'Paused', updated: now };
    const fresh = it.id !== rmSpKey;
    if (fresh) {
      rmSpKey = it.id;
      rmSp = { media: mm, device: dev.name || '', cover: '', lyrics: { key: it.id, lines: [], loading: true } };
      rmSendAll(); spotifySoon();
      const imgs = ((it.album && it.album.images) || []).slice().sort((a, b) => (b.width || 0) - (a.width || 0));
      const url = (imgs.find((x) => (x.width || 0) <= 640) || imgs[0] || {}).url;
      if (url) net.fetch(url).then((r) => r.ok ? r.arrayBuffer() : null).then((b) => {
        if (!b || !rmSp || rmSpKey !== it.id) return;
        rmSp.cover = 'data:image/jpeg;base64,' + Buffer.from(b).toString('base64'); rmLastCover = rmSp.cover; rmSend('cover', rmSp.cover);
      }).catch(() => {});
      findLyrics(mm).then((r) => r, () => ({ lines: [] })).then((r) => {
        if (!rmSp || rmSpKey !== it.id) return;
        rmSp.lyrics = { key: it.id, ...r }; rmSend('lyrics', rmSp.lyrics);
      });
      return;
    }
    // Same song: only resend when the play state changed or the clock drifted noticeably (a seek).
    const o = rmSp.media, predicted = o.position + (o.status === 'Playing' ? (now - o.updated) / 1000 : 0);
    rmSp.device = dev.name || rmSp.device;
    if (o.status !== mm.status || Math.abs(predicted - mm.position) > 0.3) { rmSp.media = mm; rmSend('media', rmMedia()); }
  } catch (e) { rmSpSeen = 'error: ' + (e.message || e); /* keep the last state; Spotify hiccups are common */ }
  finally { rmSpBusy = false; }
}
function rmSpSync() {
  const want = rmClients.size > 0 && !!sp.refresh && !!S.spotify.clientId;
  if (want && !rmSpTimer) { rmSpTimer = setInterval(rmSpPoll, 1000); rmSpPoll(); }
  if (!want && rmSpTimer) { clearInterval(rmSpTimer); rmSpTimer = null; if (rmSp) { rmSp = null; rmSpKey = ''; } }
}
// Play / pause / skip / seek on the Spotify device itself. Needs the playback-control permission (reconnect
// Spotify once) and Premium; returns false so the caller can fall back to the PC's media keys.
async function rmSpControl(c, t) {
  try {
    if (!sp.access || Date.now() > sp.exp) await spToken({ grant_type: 'refresh_token', refresh_token: sp.refresh, client_id: S.spotify.clientId });
    const playing = rmSp && rmSp.media.status === 'Playing';
    const [method, path] = c === 'play' ? ['PUT', playing ? '/me/player/pause' : '/me/player/play'] : c === 'next' ? ['POST', '/me/player/next']
      : c === 'prev' ? ['POST', '/me/player/previous'] : ['PUT', '/me/player/seek?position_ms=' + Math.round(t * 1000)];
    const r = await net.fetch('https://api.spotify.com/v1' + path, { method, headers: { Authorization: 'Bearer ' + sp.access } });
    if (!r.ok) { console.log('[spotify control]', c, r.status); return false; }
    setTimeout(rmSpPoll, 300);
    return true;
  } catch { return false; }
}
const rmOffsets = () => ({ offset: S.lyrics.offset || 0, songOffset: S.lyrics.songOffset || 0, style: S.remote.style });
function rmRelay(ch, data) {
  if (!rmClients.size) return;
  if (ch === 'media') {
    if (rmSp) return;
    if (media.cover !== rmLastCover) { rmLastCover = media.cover; rmSend('cover', media.cover || ''); }
    rmSend('media', rmMedia());
  } else if (ch === 'lyrics') { if (!rmSp) rmSend('lyrics', data); }
  else if (ch === 'spotify') rmSend('spotify', { queue: data.queue || [], connected: !!data.connected });
  else if (ch === 'settings') { rmSend('opts', rmOffsets()); rmSend('settings', rmSettings()); }
}
let rmBeat = false;
function rmAudio(f) {
  if (!rmClients.size || rmSp) return;
  if (f.beat) rmBeat = true;
  const now = Date.now(); if (now - rmLastAudio < 33) return; // ~30 fps is plenty over Wi-Fi
  rmLastAudio = now;
  // The whole analysis frame (128 bins + 256-point waveform), so the iPad can run the same visualizers as the PC.
  const b64 = (a) => Buffer.from(Uint8Array.from(a || [])).toString('base64'), r = (x) => +(x || 0).toFixed(3);
  rmSend('a', { f: b64(f.f), w: b64(f.w), l: r(f.level), b: r(f.bass), m: r(f.mid), t: r(f.treble), x: r(f.flux), beat: rmBeat });
  rmBeat = false;
}
// Settings for the iPad's renderers, minus anything private (Spotify login, the link password).
const rmSettings = () => { const { remote, spotify, ...rest } = S; return rest; };
function rmStop() {
  for (const r of rmClients) { try { r.end(); } catch {} }
  rmClients.clear();
  for (const r of rmPcm) { try { r.end(); } catch {} }
  if (rmPcm.size) { rmPcm.clear(); rmPcmSync(); }
  if (rmServer) { try { rmServer.close(); } catch {} rmServer = null; }
}
const RM_FILES = ['web-api.js', 'common.js', 'viz.js', 'lyrics.js', 'stage.js', 'widget.html', 'stage.html', 'fullscreen.html', 'study.html'];
// Answer mDNS queries for "wavelet.local" so the iPad link keeps working when the PC's IP changes.
// One responder per LAN address: on a PC with several adapters (Ethernet, Bluetooth, virtual ones) the
// library's default would send answers out of whichever adapter Windows prefers, not the Wi-Fi the iPad is on.
let rmMdns = [], rmMdnsIPs = '', rmMdnsTimer = null, rmMdnsLog = [];
const RM_HOST = 'wavelet.local';
function rmMdnsOpen(ip) {
  const md = require('multicast-dns')({ interface: ip, bind: '0.0.0.0', reuseAddr: true });
  md.on('query', (q, rinfo) => {
    const mine = (q.questions || []).filter((x) => String(x.name).toLowerCase() === RM_HOST);
    if (!mine.length) return;
    // iOS often asks for several record types at once (HTTPS first, then A); answer if any of them is A.
    const ask = mine.find((x) => x.type === 'A' || x.type === 'ANY') || mine[0];
    rmMdnsLog = [...rmMdnsLog.slice(-19), `${new Date().toLocaleTimeString()} ${rinfo.address} ${ask.type} via ${ip}`];
    if (ask.type !== 'A' && ask.type !== 'ANY') return; // nothing to say for AAAA; the iPad then uses the A answer
    const res = { answers: [{ name: RM_HOST, type: 'A', ttl: 120, flush: true, data: ip }] };
    md.respond(res);                                 // multicast, for everyone
    md.respond(res, rinfo);                          // and straight back to whoever asked
  });
  md.on('error', (e) => console.log('[mdns]', ip, e.message));
  md.on('warning', () => {});
  return md;
}
function rmMdnsSync() {
  const ips = rmIPs(), key = ips.join(',');
  if (key === rmMdnsIPs && rmMdns.length) return;
  rmMdnsStop(true); rmMdnsIPs = key;
  for (const ip of ips) { try { rmMdns.push(rmMdnsOpen(ip)); } catch (e) { console.log('[mdns] off', ip, e.message); } }
}
function rmMdnsStart() { rmMdnsSync(); if (!rmMdnsTimer) rmMdnsTimer = setInterval(rmMdnsSync, 15000); }
function rmMdnsStop(keepTimer) {
  for (const md of rmMdns) { try { md.destroy(); } catch {} }
  rmMdns = []; rmMdnsIPs = '';
  if (!keepTimer && rmMdnsTimer) { clearInterval(rmMdnsTimer); rmMdnsTimer = null; }
}
function rmStart() {
  rmStop(); rmError = '';
  if (!S.remote.enabled) { rmMdnsStop(); rmPublish(); return; }
  if (!/^[0-9a-f]{32}$/.test(S.remote.token || '')) { S.remote.token = require('crypto').randomBytes(16).toString('hex'); save(); }
  const page = path.join(__dirname, 'src', 'remote.html'), icon = path.join(__dirname, 'src', 'remote-icon.png');
  rmServer = require('http').createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/icon.png') { res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'max-age=86400' }); return fs.createReadStream(icon).on('error', () => res.end()).pipe(res); }
    const cookieK = (/(?:^|;s*)wvk=([0-9a-f]{32})/.exec(req.headers.cookie || '') || [])[1];
    if (u.searchParams.get('k') !== S.remote.token && cookieK !== S.remote.token) { res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('連結不正確：請在電腦的 Wavelet 控制台「iPad 畫面」重新掃描 QR code。'); }
    if (u.pathname.startsWith('/app/')) {
      // The PC's own renderers, served as-is plus a small shim that feeds them from the iPad page.
      const name = u.pathname.slice(5);
      if (!RM_FILES.includes(name)) { res.writeHead(404); return res.end(); }
      let body = fs.readFileSync(path.join(__dirname, 'src', name), 'utf8');
      if (name.endsWith('.html')) body = body.replace('<script src="common.js"></script>', '<script src="web-api.js"></script><script src="common.js"></script>');
      res.writeHead(200, { 'Content-Type': (name.endsWith('.js') ? 'text/javascript' : 'text/html') + '; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(body);
    }
    if (u.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
        'Set-Cookie': `wvk=${S.remote.token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000` });
      return fs.createReadStream(page).pipe(res);
    }
    if (u.pathname === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write('retry: 2000\n\n');
      rmClients.add(res); rmPublish(); rmSpSync();
      rmWrite(res, 'cover', rmCover()); rmLastCover = rmCover();
      rmWrite(res, 'media', rmMedia()); rmWrite(res, 'lyrics', rmLyrics()); rmWrite(res, 'opts', rmOffsets()); rmWrite(res, 'settings', rmSettings());
      rmWrite(res, 'spotify', { queue: spState.queue || [], connected: !!spState.connected });
      const ping = setInterval(() => rmWrite(res, 'ping', Date.now()), 15000);
      req.on('close', () => { clearInterval(ping); rmClients.delete(res); rmPublish(); rmSpSync(); });
      return;
    }
    if (u.pathname === '/log' && req.method === 'POST') { // the iPad page reports what its sound player is doing
      rmClientLog = [...rmClientLog.slice(-39), new Date().toLocaleTimeString() + ' ' + String(u.searchParams.get('m') || '').slice(0, 300)];
      res.writeHead(204); return res.end();
    }
    if (u.pathname === '/diag') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ mdns: rmMdnsLog, ips: rmIPs(), responders: rmMdns.length, client: rmClientLog, pages: [...rmClients].map((r) => r.socket && r.socket.remoteAddress), sound: [...rmPcm].map((r) => ({ ip: r.socket && r.socket.remoteAddress, sentKB: Math.round((r.socket ? r.socket.bytesWritten : 0) / 1024), queued: r.writableLength })), pcmRate: rmPcmRate, spotifySeen: rmSpSeen, spotifyFollow: rmSp ? { device: rmSp.device, title: rmSp.media.title, status: rmSp.media.status, lyrics: (rmSp.lyrics.lines || []).length, cover: !!rmSp.cover } : null, mutedPC: rmMuted, media: media.status, pcmChunks: rmPcmChunks })); }
    if (u.pathname === '/pcm') {
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Rate': String(rmPcmRate) });
      try { res.socket.setNoDelay(true); } catch {}
      rmPcm.add(res); rmPcmSync();
      req.on('close', () => { rmPcm.delete(res); rmPcmSync(); });
      return;
    }
    if (u.pathname === '/cmd' && req.method === 'POST') {
      const c = u.searchParams.get('c'), t = Math.max(0, +u.searchParams.get('t') || 0);
      const viaPC = () => { if (['play', 'next', 'prev'].includes(c)) mediaCmd(c); else if (c === 'seek') mediaCmd('seek ' + t.toFixed(2)); };
      if (rmSp && ['play', 'next', 'prev', 'seek'].includes(c)) rmSpControl(c, t).then((ok) => { if (!ok) viaPC(); });
      else viaPC();
      res.writeHead(204); return res.end();
    }
    res.writeHead(404); res.end();
  });
  rmServer.on('error', (e) => { rmError = e.code === 'EADDRINUSE' ? `連接埠 ${S.remote.port} 被其他程式占用` : String(e.message || e); rmServer = null; rmPublish(); });
  rmServer.listen(S.remote.port, '0.0.0.0', rmPublish);
  rmMdnsStart();
}

/* ------------------------------------------------------------------ lyrics (lrclib.net) */
function parseLRC(txt) {
  const out = [];
  for (const row of (txt || '').split(/\r?\n/)) {
    const stamps = [...row.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    const text = row.replace(/\[[^\]]*\]/g, '').trim();
    for (const s of stamps) out.push({ t: +s[1] * 60 + +s[2], text });
  }
  return out.sort((a, b) => a.t - b.t);
}
// "Because Of You (Remastered) - Live" -> "because of you"
const normTitle = (s) => String(s || '').toLowerCase().replace(/\s*[([（【].*?[)\]）】]/g, '').replace(/\s+-\s+.*$/, '').replace(/feat\.?.*$/, '').replace(/[^\p{L}\p{N}]+/gu, '');
const sameTitle = (a, b) => { const x = normTitle(a), y = normTitle(b); return !!x && !!y && (x === y || (x.length > 3 && y.length > 3 && (x.includes(y) || y.includes(x)))); };
const artistsOf = (s) => String(s || '').toLowerCase().split(/\s*(?:,|&|、|\/|;| x | feat\.? | ft\.? | and )\s*/).map((a) => a.replace(/[^\p{L}\p{N}]+/gu, '')).filter(Boolean);
const sameArtist = (a, b) => { const x = artistsOf(a), y = artistsOf(b); return !y.length || x.some((p) => y.some((q) => p === q || p.includes(q) || q.includes(p))); };
async function fetchLyrics(m) {
  const key = `${m.title}|${m.artist}`;
  // The iPad screen shows lyrics too, so fetch them while it is on even if desktop lyrics are off.
  const wanted = S.lyrics.enabled || S.stage.enabled || S.remote.enabled;
  lyrics = { key, lines: [], loading: wanted };
  broadcast('lyrics', lyrics);
  if (!wanted) return;
  try {
    const r = await findLyrics(m);
    if (lyrics.key !== key) return;
    lyrics = { key, ...r };
  } catch { lyrics = { key, lines: [] }; }
  broadcast('lyrics', lyrics);
}
// lrclib lookup for any track: { lines, plain }.
async function findLyrics(m) {
  const get = async (u) => { const r = await net.fetch(u, { headers: { 'User-Agent': 'Wavelet/1.0' } }); return r.ok ? r.json() : null; };
  {
    const q = { track_name: m.title, artist_name: m.artist };
    let res = m.duration > 0 ? await get('https://lrclib.net/api/get?' + new URLSearchParams({ ...q, duration: Math.round(m.duration) })) : null;
    if (!res || !res.syncedLyrics) {
      // lrclib's search is fuzzy and happily returns other songs, so only accept a result whose
      // title and artist really match, preferring the closest duration.
      const list = (await get('https://lrclib.net/api/search?' + new URLSearchParams(q))) || [];
      const best = list
        .filter((x) => x.syncedLyrics && sameTitle(x.trackName, m.title) && sameArtist(x.artistName, m.artist))
        .map((x) => ({ x, d: m.duration > 0 && x.duration ? Math.abs(x.duration - m.duration) : 0 }))
        .sort((a, b) => a.d - b.d)[0];
      res = best ? best.x : res && sameTitle(res.trackName, m.title) ? res : null;
    }
    return { lines: parseLRC(res && res.syncedLyrics), plain: res && !res.syncedLyrics ? res.plainLyrics : '' };
  }
}

/* ------------------------------------------------------------------ listening stats */
const today = () => new Date().toISOString().slice(0, 10);
function statsSummary() {
  const top = Object.values(stats.tracks).sort((a, b) => b.secs - a.secs).slice(0, 5);
  const days = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10); days.push({ d, secs: stats.days[d] || 0 }); }
  return { total: stats.total, today: stats.days[today()] || 0, top, days, tracks: Object.keys(stats.tracks).length };
}
setInterval(() => {
  if (media.status === 'Playing' && media.title) {
    const k = `${media.title}|${media.artist}`;
    const t = (stats.tracks[k] = stats.tracks[k] || { title: media.title, artist: media.artist, secs: 0, plays: 0 });
    t.secs++; if (t.secs % 600 === 30 || t.secs === 30) t.plays++;
    stats.total++; stats.days[today()] = (stats.days[today()] || 0) + 1;
  }
}, 1000);
setInterval(() => { try { fs.writeFileSync(STATS_FILE, JSON.stringify(stats)); } catch {} broadcast('stats', statsSummary()); }, 10000);

/* ------------------------------------------------------------------ weather (open-meteo) */
let weatherT = null, weatherCity = '';
async function fetchWeather() {
  try {
    const city = S.pro.cards.weather.city || 'Taipei';
    const g = await (await net.fetch('https://geocoding-api.open-meteo.com/v1/search?' + new URLSearchParams({ name: city, count: 1 }))).json();
    const loc = g.results && g.results[0];
    if (!loc) { weather = { error: `找不到城市：${city}` }; broadcast('weather', weather); return; }
    const f = await (await net.fetch('https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
      latitude: loc.latitude, longitude: loc.longitude, timezone: 'auto', forecast_days: 4,
      current: 'temperature_2m,weather_code,wind_speed_10m,relative_humidity_2m', daily: 'temperature_2m_max,temperature_2m_min,weather_code',
    }))).json();
    weather = { city: loc.name, current: f.current, daily: f.daily };
  } catch (e) { weather = { error: '無法取得天氣' }; }
  broadcast('weather', weather);
}
function syncWeather() {
  const on = S.pro.cards.weather.enabled;
  if (on && (!weatherT || weatherCity !== S.pro.cards.weather.city)) {
    clearInterval(weatherT); weatherCity = S.pro.cards.weather.city;
    fetchWeather(); weatherT = setInterval(fetchWeather, 20 * 60e3);
  } else if (!on && weatherT) { clearInterval(weatherT); weatherT = null; }
}

/* ------------------------------------------------------------------ system monitor */
let sysT = null, perfProc = null, lastCpu = null, perf = { gpu: null, rx: 0, tx: 0 };
function cpuPct() {
  const c = os.cpus().reduce((a, x) => { const t = x.times; a.idle += t.idle; a.total += t.user + t.nice + t.sys + t.irq + t.idle; return a; }, { idle: 0, total: 0 });
  const r = lastCpu ? 100 * (1 - (c.idle - lastCpu.idle) / Math.max(1, c.total - lastCpu.total)) : 0;
  lastCpu = c; return Math.max(0, Math.min(100, r));
}
function syncSysmon() {
  const on = S.pro.cards.sysmon.enabled;
  if (on && !sysT) {
    const ps = `$ErrorActionPreference='SilentlyContinue'; while($true){ $g=(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | Where-Object { $_.Name -like '*engtype_3D' } | Measure-Object UtilizationPercentage -Sum).Sum; $n=Get-CimInstance Win32_PerfFormattedData_Tcpip_NetworkInterface | Measure-Object BytesReceivedPersec,BytesSentPersec -Sum; [Console]::WriteLine((@{gpu=$g;rx=$n[0].Sum;tx=$n[1].Sum}|ConvertTo-Json -Compress)); Start-Sleep -Seconds 2 }`;
    perfProc = spawn('powershell.exe', ['-NoProfile', '-Command', ps], { windowsHide: true });
    perfProc.stdout.setEncoding('utf8');
    perfProc.stdout.on('data', (d) => { for (const l of d.split('\n')) { try { if (l.trim().startsWith('{')) perf = JSON.parse(l); } catch {} } });
    sysT = setInterval(() => {
      sys = { cpu: cpuPct(), mem: 100 * (1 - os.freemem() / os.totalmem()), memUsed: os.totalmem() - os.freemem(), memTotal: os.totalmem(),
        gpu: perf.gpu == null ? null : Math.min(100, perf.gpu), rx: perf.rx || 0, tx: perf.tx || 0 };
      broadcast('sys', sys, (w) => w._wvName === 'card-sysmon');
    }, 1000);
  } else if (!on && sysT) { clearInterval(sysT); sysT = null; if (perfProc) perfProc.kill(); perfProc = null; }
}

/* ------------------------------------------------------------------ covered / profiles */
let lastAuto = null;
function profileSnapshot() { const s = clone(S); delete s.pro.profiles; delete s.pro.activeProfile; return s; }
function applyProfile(name) {
  const p = S.pro.profiles.find((x) => x.name === name);
  if (!p) return;
  const keep = { profiles: S.pro.profiles };
  S = deepMerge(clone(DEF), clone(p.snap));
  S.pro.profiles = keep.profiles; S.pro.activeProfile = name;
  save(); syncAll(); broadcast('settings', S);
}
const inRange = (from, to) => {
  if (!from || !to) return false;
  const now = new Date(), m = now.getHours() * 60 + now.getMinutes();
  const [a, b] = [from, to].map((s) => { const [h, mm] = s.split(':').map(Number); return h * 60 + (mm || 0); });
  return a <= b ? m >= a && m < b : m >= a || m < b;
};
setInterval(() => {
  const own = new Set([...wins.values()].filter((w) => !w.isDestroyed()).map((w) => native.hwndOf(w)));
  const f = native.foreground(own);
  fgExe = f.exe || fgExe;
  if (f.covered !== covered) { covered = f.covered; broadcast('covered', covered); }
  const ps = S.pro.profiles;
  const hit = ps.find((p) => p.auto && p.auto.app && f.exe && f.exe === p.auto.app.toLowerCase()) || ps.find((p) => p.auto && inRange(p.auto.from, p.auto.to));
  const key = hit ? hit.name : null;
  if (key !== lastAuto) { lastAuto = key; if (hit && S.pro.activeProfile !== hit.name) applyProfile(hit.name); }
}, 1500);

/* ------------------------------------------------------------------ IPC */
ipcMain.handle('state:get', () => snapshot());
ipcMain.handle('settings:patch', (_e, patch) => {
  const weatherCityBefore = S.pro.cards.weather.city;
  deepMerge(S, patch);
  if (patch.lyrics && patch.lyrics.enabled && media.title) fetchLyrics(media);
  if (patch.spotify) spStart();
  if (patch.remote && 'mutePC' in patch.remote) rmPcmSync();
  if (patch.remote && ('enabled' in patch.remote || 'port' in patch.remote)) { rmStart(); if (S.remote.enabled && media.title && !(lyrics.lines || []).length) fetchLyrics(media); }
  save(); syncAll(); broadcast('settings', S);
  if (S.pro.cards.weather.city !== weatherCityBefore) fetchWeather();
  return S;
});
ipcMain.handle('app:cmd', async (e, cmd, arg) => {
  switch (cmd) {
    case 'media': mediaCmd(arg); return true;
    case 'remote-info': {
      const info = rmInfo();
      info.qr = info.urls[0] ? await require('qrcode').toString(info.urls[0], { type: 'svg', margin: 1, color: { dark: '#000000', light: '#ffffff' } }) : '';
      return info;
    }
    case 'remote-newlink': S.remote.token = ''; save(); rmStart(); return true;
    case 'seek': {
      const pos = Math.max(0, Math.min(media.duration || 0, +arg || 0));
      mediaCmd('seek ' + pos.toFixed(2));
      media = { ...media, position: pos, updated: Date.now() };
      broadcast('media', media);
      return true;
    }
    case 'move': {
      const w = BrowserWindow.fromWebContents(e.sender); const spec = w && WIDGETS[w._wvName]; if (!spec) return false;
      const c = spec.cfg(); if (c.lock || (w._wvName === 'vis' && c.banner)) return false;
      // _wvBounds is authoritative: reading size back from a window that was re-parented
      // across DPI contexts can come back scaled.
      if (arg.end) { w._wvDragging = false; saveBounds(w, w._wvBounds); return true; }
      w._wvDragging = true;
      const nb = { ...w._wvBounds, x: Math.round(arg.x), y: Math.round(arg.y) };
      w._wvBounds = nb; w.setBounds(nb); return true;
    }
    case 'dashboard': openDashboard(); return true;
    case 'nudge': nudge(+arg || 0); return S.lyrics.songOffset;
    case 'fullscreen': toggleFullscreen(); return true;
    case 'study': openStudy(); return true;
    case 'edit': setEdit(arg == null ? !editMode : !!arg); return editMode;
    case 'hide-all': hiddenAll = !hiddenAll; syncAll(); return hiddenAll;
    case 'resize': {
      const w = BrowserWindow.fromWebContents(e.sender); if (!w || !w._wvName) return;
      const c = WIDGETS[w._wvName] && WIDGETS[w._wvName].cfg(); if (!c || c.lock) return;
      w._wvDragging = !arg.end;
      if (arg.end) { saveBounds(w, w._wvBounds); return true; }
      const nb = { ...w._wvBounds, width: Math.max(160, Math.round(arg.w)), height: Math.max(90, Math.round(arg.h)) };
      w._wvBounds = nb; w.setBounds(nb); return true;
    }
    case 'pick-image': {
      const r = await dialog.showOpenDialog({ title: '選擇桌布圖片', properties: ['openFile'], filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp'] }] });
      if (r.canceled || !r.filePaths[0]) return null;
      const url = 'file:///' + r.filePaths[0].replace(/\\/g, '/');
      deepMerge(S, { pro: { living: { image: url, enabled: true } } }); save(); syncAll(); broadcast('settings', S);
      return url;
    }
    case 'profile-save': {
      const name = String(arg.name || '').trim(); if (!name) return false;
      const list = S.pro.profiles.filter((p) => p.name !== name);
      list.push({ name, snap: profileSnapshot(), auto: arg.auto || null });
      S.pro.profiles = list; S.pro.activeProfile = name; save(); broadcast('settings', S); return true;
    }
    case 'profile-apply': applyProfile(arg); return true;
    case 'profile-delete': S.pro.profiles = S.pro.profiles.filter((p) => p.name !== arg); save(); broadcast('settings', S); return true;
    case 'spotify-connect': return spConnect();
    case 'spotify-disconnect': spDisconnect(); return true;
    case 'spotify-refresh': await spPoll(); return spState;
    case 'open-url': if (arg === 'https://developer.spotify.com/dashboard') shell.openExternal(arg); return true;
    case 'preset-reel': {
      // Back up the current setup as a profile, then lay out: Halo visualizer centre, Poster lyrics left,
      // vinyl now-playing card bottom-left, small clock top-right.
      // keep the first backup: applying the preset again must not overwrite it with the preset itself
      if (!S.pro.profiles.some((p) => p.name === '套用前備份')) S.pro.profiles = [...S.pro.profiles, { name: '套用前備份', snap: profileSnapshot(), auto: null }];
      const wa = screen.getPrimaryDisplay().workArea, side = Math.round(Math.min(wa.width, wa.height) * 0.62);
      deepMerge(S, {
        vis: { enabled: true, style: 'Halo', look: 0, nowPlaying: false, lyrics: false, artGlow: false, backdrop: 0, feather: 0, reflection: 0, banner: false, placement: 'wallpaper',
          bounds: { x: wa.x + Math.round(wa.width * 0.56 - side / 2), y: wa.y + Math.round((wa.height - side) / 2) - 20, width: side, height: side } },
        stage: { enabled: true, style: 'Poster', placement: 'wallpaper', size: 1, matchCover: false, textColor: '#f4f1ea', highlight: '#ffffff', secondary: '#8a8a94', dim: 0, opacity: 1,
          bounds: { x: wa.x + 24, y: wa.y + Math.round(wa.height * 0.16), width: Math.round(wa.width * 0.34), height: Math.round(wa.height * 0.34) } },
        clock: { enabled: true, style: 'Minimal', size: 44, weight: 300, seconds: false, date: 'none', color: 'solid', solid: '#ffffff', placement: 'wallpaper',
          bounds: { x: wa.x + wa.width - 260, y: wa.y + 16, width: 240, height: 90 } },
        pro: { cards: { now: { enabled: true, look: 'Vinyl', glass: false, opacity: 1, placement: 'wallpaper',
          bounds: { x: wa.x, y: wa.y + wa.height - 380, width: 560, height: 360 } } } },
      });
      S.pro.activeProfile = null;
      for (const k of ['vis', 'stage', 'clock', 'card-now']) { const w = wins.get(k); if (w) { w.destroy(); wins.delete(k); } }
      save(); syncAll(); broadcast('settings', S); return true;
    }
    case 'reset-layout': for (const k of Object.keys(WIDGETS)) WIDGETS[k].cfg().bounds = null; for (const k of Object.keys(WIDGETS)) { const w = wins.get(k); if (w) { w.destroy(); wins.delete(k); } } save(); syncAll(); return true;
    case 'audio-restart': if (audioWin) audioWin.webContents.send('settings', S); return true;
    case 'quit': app._quitting = true; app.quit(); return true;
  }
});

/* ------------------------------------------------------------------ tray */
function trayIcon() {
  const n = 32, buf = Buffer.alloc(n * n * 4);
  const heights = [10, 18, 26, 16, 22, 12];
  for (let i = 0; i < 6; i++) {
    const x0 = 2 + i * 5, h = heights[i];
    for (let x = x0; x < x0 + 3; x++) for (let y = n - 3 - h; y < n - 3; y++) {
      const o = (y * n + x) * 4, t = i / 5;
      buf[o] = Math.round(246 * (1 - t) + 236 * t); buf[o + 1] = Math.round(92 * (1 - t) + 72 * t); buf[o + 2] = Math.round(139 * (1 - t) + 236 * t); buf[o + 3] = 255; // BGRA
    }
  }
  return nativeImage.createFromBitmap(buf, { width: n, height: n });
}
function buildTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '開啟控制台', click: openDashboard },
    { label: '全螢幕播放 (Ctrl+Alt+F)', click: toggleFullscreen },
    { label: '讀書模式 (Ctrl+Alt+S)', click: openStudy },
    { label: hiddenAll ? '顯示小工具 (Ctrl+Alt+M)' : '隱藏小工具 (Ctrl+Alt+M)', click: () => { hiddenAll = !hiddenAll; syncAll(); } },
    { label: editMode ? '完成排版' : '移動 / 調整小工具 (Ctrl+Alt+E)', click: () => setEdit(!editMode) },
    { type: 'separator' },
    ...(S.pro.profiles.length ? [{ label: '設定檔', submenu: S.pro.profiles.map((p) => ({ label: p.name, type: 'radio', checked: S.pro.activeProfile === p.name, click: () => applyProfile(p.name) })) }, { type: 'separator' }] : []),
    { label: '結束 Wavelet', click: () => { app._quitting = true; app.quit(); } },
  ]));
}

/* ------------------------------------------------------------------ lifecycle */
app.on('second-instance', openDashboard);
app.whenReady().then(() => {
  tray = new Tray(trayIcon());
  tray.setToolTip('Wavelet');
  tray.on('click', openDashboard);
  globalShortcut.register('Control+Alt+M', () => { hiddenAll = !hiddenAll; syncAll(); });
  globalShortcut.register('Control+Alt+F', toggleFullscreen);
  globalShortcut.register('Control+Alt+E', () => setEdit(!editMode));
  const reg = (acc, fn) => { try { globalShortcut.register(acc, fn); } catch (e) { console.error('shortcut', acc, e.message); } };
  reg('Control+Alt+S', openStudy);
  reg('Control+Alt+L', () => { S.stage.enabled = !S.stage.enabled; save(); syncAll(); broadcast('settings', S); });
  reg('Control+Alt+[', () => nudge(-0.25));
  reg('Control+Alt+]', () => nudge(0.25));
  startAudio();
  startMedia();
  rmStart();
  spLoad(); spStart();
  syncAll();
  if (firstRun || process.argv.includes('--dashboard')) openDashboard();
  screen.on('display-metrics-changed', () => { for (const [k, w] of [...wins]) if (k.startsWith('layer-') || k.startsWith('glow-') || k.startsWith('trail-')) { w.destroy(); wins.delete(k); } syncAll(); });
  // Re-attach if Explorer restarts: its child windows die with it, so recreate whatever is missing.
  setInterval(() => { syncLayers(); Object.keys(WIDGETS).forEach(placeWidget); syncOverlays(); syncCursor(); }, 5000);
});
app.on('window-all-closed', (e) => e.preventDefault?.());
app.on('will-quit', () => { globalShortcut.unregisterAll(); if (mediaProc) mediaProc.kill(); if (perfProc) perfProc.kill(); try { fs.writeFileSync(STATS_FILE, JSON.stringify(stats)); } catch {} });
