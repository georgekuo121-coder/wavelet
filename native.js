// Win32 helpers via koffi: wallpaper embedding, media keys, foreground-window info.
let koffi, u32, k32, ok = false;
const fn = {};
try {
  koffi = require('koffi');
  u32 = koffi.load('user32.dll');
  k32 = koffi.load('kernel32.dll');
  const EnumProc = koffi.proto('bool __stdcall WvEnumProc(uintptr_t h, intptr_t l)');
  fn.FindWindowW = u32.func('uintptr_t __stdcall FindWindowW(str16 c, str16 n)');
  fn.FindWindowExW = u32.func('uintptr_t __stdcall FindWindowExW(uintptr_t p, uintptr_t a, str16 c, str16 n)');
  fn.SendMessageTimeoutW = u32.func('intptr_t __stdcall SendMessageTimeoutW(uintptr_t h, uint32_t m, uintptr_t w, intptr_t l, uint32_t f, uint32_t t, _Out_ uintptr_t* r)');
  fn.SetParent = u32.func('uintptr_t __stdcall SetParent(uintptr_t c, uintptr_t p)');
  fn.SetWindowPos = u32.func('bool __stdcall SetWindowPos(uintptr_t h, uintptr_t after, int x, int y, int cx, int cy, uint32_t f)');
  fn.GetWindowRect = u32.func('bool __stdcall GetWindowRect(uintptr_t h, _Out_ int32_t* r)');
  fn.EnumWindows = u32.func('bool __stdcall EnumWindows(WvEnumProc* cb, intptr_t l)');
  fn.GetForegroundWindow = u32.func('uintptr_t __stdcall GetForegroundWindow()');
  fn.IsZoomed = u32.func('bool __stdcall IsZoomed(uintptr_t h)');
  fn.GetClassNameW = u32.func('int __stdcall GetClassNameW(uintptr_t h, _Out_ uint16_t* b, int n)');
  fn.GetWindowThreadProcessId = u32.func('uint32_t __stdcall GetWindowThreadProcessId(uintptr_t h, _Out_ uint32_t* pid)');
  fn.MonitorFromWindow = u32.func('uintptr_t __stdcall MonitorFromWindow(uintptr_t h, uint32_t f)');
  fn.GetMonitorInfoW = u32.func('bool __stdcall GetMonitorInfoW(uintptr_t m, _Inout_ int32_t* info)');
  fn.keybd_event = u32.func('void __stdcall keybd_event(uint8_t vk, uint8_t scan, uint32_t flags, uintptr_t extra)');
  fn.OpenProcess = k32.func('uintptr_t __stdcall OpenProcess(uint32_t a, bool inh, uint32_t pid)');
  fn.CloseHandle = k32.func('bool __stdcall CloseHandle(uintptr_t h)');
  fn.QueryFullProcessImageNameW = k32.func('bool __stdcall QueryFullProcessImageNameW(uintptr_t h, uint32_t f, _Out_ uint16_t* b, _Inout_ uint32_t* n)');
  fn.EnumProc = EnumProc;
  const POINT = koffi.struct('WvPOINT', { x: 'int32_t', y: 'int32_t' });
  fn.WindowFromPoint = u32.func('uintptr_t __stdcall WindowFromPoint(WvPOINT p)');
  fn.GetAncestor = u32.func('uintptr_t __stdcall GetAncestor(uintptr_t h, uint32_t f)');
  fn.GetAsyncKeyState = u32.func('int16_t __stdcall GetAsyncKeyState(int vk)');
  void POINT;
  ok = true;
} catch (e) { console.error('native unavailable', e.message); }

const hwndOf = (win) => {
  const b = win.getNativeWindowHandle();
  return b.length >= 8 ? b.readBigUInt64LE(0) : BigInt(b.readUInt32LE(0));
};
const big = (v) => (typeof v === 'bigint' ? v : BigInt(v || 0));

function className(h) {
  const b = new Uint16Array(256);
  const n = fn.GetClassNameW(h, b, 256);
  return String.fromCharCode(...b.slice(0, n));
}

// Returns { parent, insertAfter, origin:{x,y} } describing where wallpaper-level windows go.
function findWallpaperHost() {
  if (!ok) return null;
  const progman = big(fn.FindWindowW('Progman', null));
  if (!progman) return null;
  fn.SendMessageTimeoutW(progman, 0x052C, 0xD, 0x1, 0, 1000, [0]);
  fn.SendMessageTimeoutW(progman, 0x052C, 0, 0, 0, 1000, [0]);
  const rect = new Int32Array(4);
  fn.GetWindowRect(progman, rect);
  const origin = { x: rect[0], y: rect[1] };
  // Windows 11 24H2+: SHELLDLL_DefView and the wallpaper WorkerW are both children of Progman.
  const defView = big(fn.FindWindowExW(progman, 0, 'SHELLDLL_DefView', null));
  const childWorker = big(fn.FindWindowExW(progman, 0, 'WorkerW', null));
  if (defView && childWorker) return { parent: progman, insertAfter: defView, origin, layout: 'new' };
  // Legacy layout: icons live in a top-level WorkerW; the wallpaper WorkerW is the next sibling.
  let worker = 0n;
  const cb = koffi.register((h) => {
    const dv = big(fn.FindWindowExW(h, 0, 'SHELLDLL_DefView', null));
    if (dv) worker = big(fn.FindWindowExW(0, h, 'WorkerW', null));
    return true;
  }, koffi.pointer(fn.EnumProc));
  fn.EnumWindows(cb, 0);
  koffi.unregister(cb);
  if (worker) return { parent: worker, insertAfter: 0n, origin, layout: 'legacy' };
  return { parent: progman, insertAfter: defView || 0n, origin, layout: 'progman' };
}

// Physical-pixel rect for an Electron window, positioned inside the wallpaper host.
function embed(win, physRect) {
  if (!ok) return false;
  try {
    const host = findWallpaperHost();
    if (!host) return false;
    const h = hwndOf(win);
    fn.SetParent(h, host.parent);
    placeEmbedded(win, physRect, host);
    win._wvHost = host;
    return true;
  } catch (e) { console.error('embed failed', e); return false; }
}
function placeEmbedded(win, r, host = win._wvHost) {
  if (!ok || !host) return;
  const SWP_NOACTIVATE = 0x10, SWP_SHOWWINDOW = 0x40;
  // insertAfter = DefView puts us directly beneath the icons; 0 (HWND_TOP) = top of the WorkerW's children.
  fn.SetWindowPos(hwndOf(win), host.insertAfter || 0n, r.x - host.origin.x, r.y - host.origin.y, r.width, r.height, SWP_NOACTIVATE | SWP_SHOWWINDOW);
}
function unembed(win) {
  if (!ok) return;
  try { fn.SetParent(hwndOf(win), 0n); win._wvHost = null; } catch (e) {}
}

const VK = { next: 0xB0, prev: 0xB1, stop: 0xB2, play: 0xB3 };
function mediaKey(cmd) {
  if (!ok || !VK[cmd]) return;
  fn.keybd_event(VK[cmd], 0, 0, 0n);
  fn.keybd_event(VK[cmd], 0, 2, 0n);
}

const SHELL = new Set(['Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd', 'SHELLDLL_DefView']);
// { exe, covered } for the current foreground window.
function foreground(ownHwnds) {
  if (!ok) return { exe: '', covered: false };
  try {
    const h = big(fn.GetForegroundWindow());
    if (!h || ownHwnds.has(h)) return { exe: '', covered: false };
    const cls = className(h);
    let exe = '';
    const pid = [0];
    fn.GetWindowThreadProcessId(h, pid);
    const ph = big(fn.OpenProcess(0x1000, false, pid[0]));
    if (ph) {
      const b = new Uint16Array(520), n = [520];
      if (fn.QueryFullProcessImageNameW(ph, 0, b, n)) exe = String.fromCharCode(...b.slice(0, n[0])).split('\\').pop().toLowerCase();
      fn.CloseHandle(ph);
    }
    if (SHELL.has(cls)) return { exe, covered: false };
    let covered = fn.IsZoomed(h);
    if (!covered) {
      const r = new Int32Array(4); fn.GetWindowRect(h, r);
      const mi = new Int32Array(10); mi[0] = 40;
      fn.GetMonitorInfoW(big(fn.MonitorFromWindow(h, 2)), mi);
      covered = r[0] <= mi[1] && r[1] <= mi[2] && r[2] >= mi[3] && r[3] >= mi[4];
    }
    return { exe, covered: !!covered };
  } catch (e) { return { exe: '', covered: false }; }
}

// What is under the cursor (physical point)? 'desktop' | 'own' | 'other'
function underCursor(pt, ownHwnds) {
  if (!ok) return 'other';
  try {
    const h = big(fn.WindowFromPoint({ x: Math.round(pt.x), y: Math.round(pt.y) }));
    if (!h) return 'other';
    const root = big(fn.GetAncestor(h, 2));
    if (ownHwnds.has(h) || ownHwnds.has(root)) return 'own';
    const cls = className(root);
    return cls === 'Progman' || cls === 'WorkerW' ? 'desktop' : 'other';
  } catch { return 'other'; }
}
const mouseDown = () => ok && (fn.GetAsyncKeyState(0x01) & 0x8000) !== 0;

module.exports = { ok, hwndOf, embed, unembed, placeEmbedded, mediaKey, foreground, underCursor, mouseDown };
