// Lyric stage: word-by-word lyrics in 13 styles.
// Word timings come from enhanced LRC <mm:ss.xx> tags when the lyrics have them,
// otherwise each line's time is spread across its words by length.
const Stage = (() => {
  const STYLES = [
    ['Ship', '文字', '字一個個落在緩緩飄移的 3D 牆上'],
    ['Fisheye', '文字', '三個字的堆疊，像透過魚眼鏡頭鼓起'],
    ['Visual', '文字', '置中堆疊，有圖示的字旁邊加上圖示'],
    ['Scroll', '文字', 'Apple Music 風格的整首滾動歌詞，遠的句子變小變模糊'],
    ['Fisheye Visual', '文字', '魚眼 + 圖示'],
    ['Codestyle', '圖案', '歌詞被打成程式碼，紅色游標閃爍'],
    ['Codestyle Visual', '圖案', '程式碼 + 圖示註解'],
    ['Branches', '圖案', '一條線自己長出來，每個字點亮一個節點'],
    ['Web', '圖案', '每句織成蜘蛛網，每個字一條絲'],
    ['Constellation', '圖案', '每句連成星座，一顆星一個字'],
    ['Messages', '手機', '整首歌變成群組聊天，每句一字一字打出來'],
    ['Money', '手機', '整首歌變成一串付款紀錄'],
    ['Map', '手機', '一段步行路線，每句插一根圖釘'],
    ['Notifications', '手機', '每句像鎖定畫面通知一樣跳出來'],
    ['Island', '手機', '螢幕上方的動態島，跟著每句伸縮'],
    ['Poster', '文字', '整句排成大寫海報字，大小字混排，唱到的字變亮'],
  ];
  const NAMES = STYLES.map((s) => s[0]);
  const NATIVE = new Set(['Money', 'Map', 'Notifications', 'Island']);
  const ICONS = {
    moon: '🌙', sun: '☀️', star: '⭐', stars: '✨', fire: '🔥', burn: '🔥', heart: '❤️', love: '💖', rain: '🌧️', night: '🌃', sky: '🌌',
    sea: '🌊', ocean: '🌊', wave: '🌊', water: '💧', tears: '💧', cry: '😢', eyes: '👀', kiss: '💋', home: '🏠', car: '🚗', drive: '🚗',
    money: '💸', cash: '💵', gold: '🥇', diamond: '💎', time: '⏳', clock: '⏰', world: '🌍', city: '🏙️', light: '💡', lights: '💡',
    dark: '🌑', cold: '🥶', snow: '❄️', ice: '🧊', weather: '🌦️', sweater: '🧥', music: '🎵', song: '🎶', dance: '💃', phone: '📱',
    call: '📞', party: '🎉', dream: '💭', dreams: '💭', flower: '🌸', rose: '🌹', king: '👑', queen: '👑', angel: '👼', devil: '😈',
    ghost: '👻', wind: '🌬️', storm: '⛈️', thunder: '⚡', run: '🏃', fly: '🕊️', bird: '🐦', train: '🚆', road: '🛣️', window: '🪟',
    glass: '🥂', wine: '🍷', smoke: '💨', key: '🔑', door: '🚪', baby: '👶', girl: '👧', boy: '👦', hand: '✋', hands: '🙌',
    月: '🌙', 日: '☀️', 星: '⭐', 火: '🔥', 心: '❤️', 愛: '💖', 雨: '🌧️', 夜: '🌃', 天: '🌌', 海: '🌊', 淚: '💧', 眼: '👀', 家: '🏠',
    車: '🚗', 錢: '💸', 時: '⏳', 光: '💡', 雪: '❄️', 冷: '🥶', 歌: '🎶', 舞: '💃', 夢: '💭', 花: '🌸', 風: '🌬️', 路: '🛣️', 酒: '🍷',
  };
  const iconFor = (w) => ICONS[w.toLowerCase().replace(/[^a-z㐀-鿿]/g, '')] || null;
  const DEMO = ['Midnight trains are humming low', 'Neon rain across the window glass', 'I count the stars you left behind', 'Hold the moon until the morning', 'Every heartbeat turns to fire', 'We dance until the city sleeps'];
  const CJK = '\\u3040-\\u30ff\\u3400-\\u9fff\\uac00-\\ud7af';
  const TOKEN = new RegExp(`<(\\d+):(\\d+(?:\\.\\d+)?)>|([${CJK}])|([^\\s${CJK}<]+)`, 'g');

  /* ---------------- timing ---------------- */
  function tokenize(text) {
    const out = []; let pend = null, m, depth = 0;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(text))) {
      if (m[1]) { pend = +m[1] * 60 + +m[2]; continue; }
      const w = m[3] || m[4], open = /^[(（]/.test(w);
      if (open) depth++;
      out.push({ w, t: pend, cjk: !!m[3], bg: depth > 0 }); pend = null; // bg = background vocals, sung in (parentheses)
      if (/[)）]$/.test(w)) depth = Math.max(0, depth - 1);
    }
    return out;
  }
  function build(lines) {
    const L = [];
    for (let i = 0; i < lines.length; i++) {
      const text = (lines[i].text || '').trim(); if (!text) continue;
      const start = lines[i].t, next = lines[i + 1] ? lines[i + 1].t : start + 6;
      const words = tokenize(text); if (!words.length) continue;
      const span = Math.max(0.6, Math.min(next - start, Math.max(1.2, words.length * 0.55)) * 0.92);
      const weight = words.map((w) => (w.cjk ? 1 : 0.5 + Math.min(10, w.w.length) * 0.22));
      const tot = weight.reduce((a, b) => a + b, 0);
      let acc = 0;
      words.forEach((w, k) => { if (w.t == null) w.t = start + (acc / tot) * span; acc += weight[k]; });
      words.forEach((w, k) => { w.end = k + 1 < words.length ? Math.max(w.t + 0.05, words[k + 1].t) : Math.max(w.t + 0.3, start + span); w.icon = iconFor(w.w); });
      L.push({ t: start, end: next, text, words, wordLevel: /<\d+:\d+/.test(text) });
    }
    return L;
  }
  const demoLines = (() => { const out = []; let t = 0; for (const s of DEMO) { out.push({ t, text: s }); t += 3.2; } return { lines: build(out), total: t }; })();
  let cache = { key: null, L: [] };
  function timeline(lyrics, pos, demo) {
    if (demo) {
      const p = (performance.now() / 1000) % demoLines.total;
      return { L: demoLines.lines, pos: p, demo: true };
    }
    if (!lyrics || !(lyrics.lines || []).length) return { L: [], pos, demo: false };
    if (cache.key !== lyrics.key || cache.n !== lyrics.lines.length) cache = { key: lyrics.key, n: lyrics.lines.length, L: build(lyrics.lines) };
    return { L: cache.L, pos, demo: false };
  }
  function locate(L, pos) {
    let li = -1; for (let i = 0; i < L.length; i++) { if (L[i].t <= pos) li = i; else break; }
    let wi = -1; if (li >= 0) L[li].words.forEach((w, k) => { if (w.t <= pos) wi = k; });
    return { li, wi };
  }

  /* ---------------- helpers ---------------- */
  const mem = new WeakMap();
  const S = (g) => { let s = mem.get(g); if (!s) mem.set(g, (s = {})); return s; };
  const font = (o, px, wt = 700) => `${wt} ${Math.round(px)}px "${o.font}", "Microsoft JhengHei", "Segoe UI Emoji", sans-serif`;
  const frac = (w, pos) => (pos < w.t ? 0 : pos >= w.end ? 1 : (pos - w.t) / Math.max(0.05, w.end - w.t));
  const colorOf = (o, w, pos) => { const f = frac(w, pos); return f >= 1 ? o.text : f > 0 ? o.hl : o.sec; };
  const ease = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const rng = (seed) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const rgba = (c, a) => { if (c.startsWith('#')) { const n = parseInt(c.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; } return c.replace(/\)$/, ` / ${a})`); };
  // wrap words into centred rows
  function rows(g, words, maxW) {
    const sp = g.measureText(' ').width, out = []; let cur = { items: [], width: 0 };
    words.forEach((w, k) => {
      const ww = g.measureText(w.w).width, gap = cur.items.length ? (w.cjk && words[k - 1].cjk ? 0 : sp) : 0;
      if (cur.items.length && cur.width + gap + ww > maxW) { out.push(cur); cur = { items: [], width: 0 }; }
      const g2 = cur.items.length ? gap : 0;
      cur.items.push({ w, x: cur.width + g2, width: ww }); cur.width += g2 + ww;
    });
    if (cur.items.length) out.push(cur);
    return out;
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

  /* ---------------- motion ---------------- */
  // Damped spring step response (stiffness 200, damping 20, mass 1): quick rise, ~4% overshoot, settled by ~0.45 s.
  const SW = Math.sqrt(200), SZ = 20 / (2 * SW), SWD = SW * Math.sqrt(1 - SZ * SZ);
  const spring = (t) => (t <= 0 ? 0 : t > 1.5 ? 1 : 1 - Math.exp(-SZ * SW * t) * (Math.cos(SWD * t) + (SZ * SW / SWD) * Math.sin(SWD * t)));
  const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  // glow that flares up and dies away: peaks at 30% of its life
  const flare = (u) => (u <= 0 || u >= 1 ? 0 : u < 0.3 ? smooth(u / 0.3) : 1 - smooth((u - 0.3) / 0.7));
  // canvas blur exists in Chromium and recent Safari; elsewhere words just skip the blur
  const CAN_BLUR = (() => { try { const c = document.createElement('canvas').getContext('2d'); c.filter = 'blur(2px)'; return c.filter === 'blur(2px)'; } catch { return false; } })();
  const setBlur = (g, px) => { if (CAN_BLUR) g.filter = px > 0.3 ? `blur(${px.toFixed(1)}px)` : 'none'; };
  // colour mixing for any CSS colour (hex, rgb, hsl): let a canvas normalise it to #rrggbb once
  const rgbCache = new Map(); let normCtx = null;
  const toRgb = (c) => {
    if (rgbCache.has(c)) return rgbCache.get(c);
    let v = null;
    try { normCtx = normCtx || document.createElement('canvas').getContext('2d'); normCtx.fillStyle = '#000'; normCtx.fillStyle = c; const m = /^#([0-9a-f]{6})$/i.exec(normCtx.fillStyle); if (m) { const n = parseInt(m[1], 16); v = [n >> 16, (n >> 8) & 255, n & 255]; } } catch {}
    rgbCache.set(c, v); return v;
  };
  const mix = (a, b, t) => { const A = toRgb(a), B = toRgb(b); if (!A || !B) return t < 0.5 ? a : b; t = Math.max(0, Math.min(1, t)); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`; };

  // One word's motion at time pos, in three states:
  //   waiting  faint, a little small, out of focus and slightly off its spot (it brightens just before its turn)
  //   active   springs into place with a small overshoot, comes into focus, colour sweeps in, a glow flares through it
  //   passed   relaxes to normal size, cools to the text colour and keeps a slow drift, so the line never freezes
  // Offsets, sizes in units of the font size; seed keeps each word's little randomness the same every frame.
  function motion(w, pos, seed, opt = {}) {
    const act = opt.act || 1.1, s0 = opt.s0 || 0.9, r = rng(seed >>> 0), jx = r() - 0.5, jy = r() - 0.5, jr = r() - 0.5;
    const a = pos - w.t, dur = Math.max(0.12, w.end - w.t), life = Math.max(0.45, Math.min(1.3, dur * 1.6));
    const rest = jr * (opt.restRot || 0);
    if (a < 0) {
      const near = smooth(1 + a / 0.6);
      return { alpha: opt.hideWaiting ? 0 : 0.18 + 0.14 * near, scale: s0 + (0.97 - s0) * near * 0.3, dx: jx * 0.3, dy: 0.12 + jy * 0.08, rot: rest + jr * 0.08,
        blur: 0.07 - 0.025 * near, hot: 0, cool: 0, a, dur, life };
    }
    const sp = spring(a), past = Math.max(0, pos - w.end), rel = smooth(past / 0.5), drift = Math.min(1, past / 6);
    let sc = s0 + (act - s0) * sp; sc += (1 - sc) * rel;
    const live = 1 - smooth(past / 0.8), bt = (opt.beat || 0) * live;
    const sus = dur > 0.9 ? smooth(a / 0.35) * (1 - smooth(past / 0.35)) : 0; // a long, held note
    sc *= 1 + bt * 0.03;
    return { beat: bt, sus,
      alpha: (0.35 + 0.65 * Math.min(1, a / 0.1)) * (1 - 0.12 * rel),
      scale: sc, dx: jx * 0.3 * (1 - sp) + jx * 0.03 * drift, dy: (0.12 + jy * 0.08) * (1 - sp) - 0.05 * drift,
      rot: rest + jr * 0.08 * (1 - sp) + jr * 0.1 * drift,
      blur: 0.07 * (1 - smooth(a / 0.2)), hot: Math.min(1, a / dur), cool: smooth(past / 0.8), a, dur, life,
    };
  }
  // Draw one word with its motion, centred on (cx, y) in the current text baseline.
  function drawWord(g, txt, cx, y, fs, m, o, wt = 800) {
    if (m.alpha <= 0.01) return;
    g.save();
    g.translate(cx + m.dx * fs, y + m.dy * fs); if (m.rot) g.rotate(m.rot); if (m.scale !== 1) g.scale(m.scale, m.scale);
    g.globalAlpha *= m.alpha; g.font = font(o, fs, wt); g.textAlign = 'center';
    setBlur(g, m.blur * fs);
    g.fillStyle = m.cool > 0 ? mix(o.hl, o.text, m.cool) : m.hot > 0 ? mix(o.sec, o.hl, 0.4 + 0.6 * m.hot) : o.sec;
    if (m.sus > 0.03) { // held note: the letters ripple like a sustained voice
      const ch = [...txt], tt = performance.now() / 1000; let x = -g.measureText(txt).width / 2; g.textAlign = 'left';
      ch.forEach((cc, i) => { g.fillText(cc, x, -Math.sin(tt * 5 + i * 0.6) * fs * 0.035 * m.sus); x += g.measureText(cc).width; });
      g.textAlign = 'center';
    } else g.fillText(txt, 0, 0);
    setBlur(g, 0);
    if ((m.a > 0 && m.a < m.dur + m.life) || m.beat > 0.05 || m.sus > 0.03) { // the glow runs through the word one letter after another, and kicks on the beat
      const ch = [...txt], n = ch.length, base = g.globalAlpha;
      let x = -g.measureText(txt).width / 2;
      g.globalCompositeOperation = 'lighter'; g.textAlign = 'left'; g.fillStyle = o.hl; g.shadowColor = o.hl;
      for (let i = 0; i < n; i++) {
        const e = Math.min(1.3, flare((m.a - (i / n) * m.dur) / m.life) + (m.beat || 0) * 0.35 + (m.sus || 0) * 0.45);
        if (e > 0.01) { g.globalAlpha = base * 0.5 * e; g.shadowBlur = fs * 0.5 * e; g.fillText(ch[i], x, 0); }
        x += g.measureText(ch[i]).width;
      }
    }
    g.restore();
  }
  // Which line is on stage, so two lines never sit on top of each other: around each change the old line spends
  // 0.25 s leaving (from 0.15 s before the new line's time to 0.1 s after), then the new one comes in.
  function stageLine(L, li, pos) {
    const nx = L[li + 1];
    if (nx && pos > nx.t - 0.15) return { i: li, exit: Math.min(1, (pos - (nx.t - 0.15)) / 0.25) };
    if (L[li - 1] && pos < L[li].t + 0.1) return { i: li - 1, exit: Math.min(1, (pos - (L[li].t - 0.15)) / 0.25) };
    return { i: li, exit: 0 };
  }
  // a leaving line grows a touch, loses focus and fades, like a camera pulling focus off it
  function exitStage(g, w, h, ex) {
    const e = smooth(ex); if (!e) return 0;
    const k = 1 + e * 0.1; g.translate(w / 2, h / 2); g.scale(k, k); g.translate(-w / 2, -h / 2); g.globalAlpha *= 1 - e;
    return e * 0.18;
  }

  /* ================= KINETIC ================= */
  function Ship(g, w, h, c, o) {
    const s = S(g), { L, li, pos } = c, px = Math.min(w, h) * 0.085 * o.size;
    s.a = (s.a || 0) + c.dt * 0.25;
    const ry = Math.sin(s.a) * 0.28, rx = Math.cos(s.a * 0.7) * 0.12;
    g.save(); g.translate(w / 2, h / 2);
    g.transform(Math.cos(ry), Math.sin(ry) * 0.18, Math.sin(rx) * 0.2, Math.cos(rx), 0, 0);
    g.textBaseline = 'middle';
    const glide = 1 - spring(pos - L[li].t); // older lines move up one slot as the new line arrives
    for (let k = 3; k >= 0; k--) {
      const line = L[li - k]; if (!line) continue;
      const kk = k ? k - glide : 0; if (kk > 2.99) continue;
      const fs = px * (kk < 1 ? 1 - 0.38 * kk : 0.62);
      g.font = font(o, fs, 800);
      const R = rows(g, line.words, w * 0.8), lh = fs * 1.15, y0 = -kk * px * 1.6 - (R.length - 1) * lh / 2 - Math.min(1, kk) * px * 0.6;
      const seed = hash(line.text);
      if (k) { // older lines: settled, dimmer and softer the further back they are
        const al = kk < 1 ? 1 - 0.72 * kk : kk < 2 ? 0.28 / kk : 0.14 * (3 - kk);
        g.save(); g.globalAlpha = al; g.fillStyle = mix(o.text, o.sec, Math.min(1, kk)); g.textAlign = 'center'; setBlur(g, kk * 1.2);
        R.forEach((r, ri) => r.items.forEach((it) => g.fillText(it.w.w, -r.width / 2 + it.x + it.width / 2, y0 + ri * lh)));
        setBlur(g, 0); g.restore();
        continue;
      }
      R.forEach((r, ri) => r.items.forEach((it) => { // words drop onto the wall: from big to their size, with a bounce
        const m = motion(it.w, pos, seed + line.words.indexOf(it.w) * 7919, { act: 1, s0: 2.1, hideWaiting: true, beat: c.beat * 0.6 });
        drawWord(g, it.w.w, -r.width / 2 + it.x + it.width / 2, y0 + ri * lh, fs, m, o, 800);
      }));
    }
    g.restore();
  }
  // Poster: the current line set as a big uppercase type block, left-aligned, words in mixed sizes.
  // Sung words are solid, upcoming ones faint; the old line slides up and fades as the new one arrives.
  const SMALL = new Set(['I', 'A', 'AN', 'THE', 'OF', 'TO', 'IN', 'ON', 'IS', 'AM', 'AT', 'MY', 'ME', 'BE', 'OR', 'AND', 'BUT', 'SO', 'IT', 'YOU', 'WE', 'OH']);
  function posterLayout(g, line, w, h, o) {
    const maxW = w * 0.94, base = Math.min(h * 0.24, w * 0.12) * o.size;
    const up = line.words.map((x, i) => ({ w: x, i, txt: x.cjk ? x.w : x.w.toUpperCase() }));
    const longest = up.reduce((m, x) => Math.max(m, x.txt.length), 0);
    up.forEach((x, k) => {
      const bare = x.txt.replace(/[^A-Z']/g, '');
      x.k = x.w.cjk ? 0.8 : bare.length === 1 ? 0.46 : SMALL.has(bare) ? (hash(bare + k) % 2 ? 0.62 : 1) : x.txt.length === longest || hash(x.txt + k) % 3 === 0 ? 1 : 0.74;
    });
    for (let fit = 1; fit > 0.3; fit *= 0.88) {
      const R = []; let row = { items: [], width: 0, hgt: 0 };
      for (const x of up) {
        const fs = base * fit * x.k; g.font = font(o, fs, 900);
        const ww = g.measureText(x.txt).width, gap = row.items.length ? fs * 0.3 : 0;
        if (row.items.length && row.width + gap + ww > maxW) { R.push(row); row = { items: [], width: 0, hgt: 0 }; }
        const g2 = row.items.length ? gap : 0;
        row.items.push({ ...x, fs, x: row.width + g2, ww }); row.width += g2 + ww; row.hgt = Math.max(row.hgt, fs); if (x.w.cjk) row.cjk = true;
      }
      if (row.items.length) R.push(row);
      // Latin caps sit tight (0.9 of the size); CJK glyphs fill the whole em box, so their rows need more room
      for (const r of R) { r.lead = r.hgt * (r.cjk ? 1.12 : 0.9); r.base = r.hgt * (r.cjk ? 0.88 : 0.8); }
      const tot = R.reduce((s, r) => s + r.lead, 0);
      if (tot <= h * 0.86 || fit < 0.35) return { R, tot };
    }
  }
  function Poster(g, w, h, c, o) {
    const s = S(g), { L, li, pos } = c;
    if (!s.cache || s.cache.L !== L || s.cache.w !== w || s.cache.h !== h || s.cache.size !== o.size || s.cache.font !== o.font) s.cache = { L, w, h, size: o.size, font: o.font, m: new Map() };
    const lay = (i) => { if (!s.cache.m.has(i)) s.cache.m.set(i, posterLayout(g, L[i], w, h, o)); return s.cache.m.get(i); };
    g.textBaseline = 'alphabetic';
    const x0 = w * 0.03, st = stageLine(L, li, pos), { R, tot } = lay(st.i), seed = hash(L[st.i].text);
    g.save();
    const exBlur = exitStage(g, w, h, st.exit);
    let y = (h - tot) / 2;
    for (const r of R) {
      const by = y + r.base;
      for (const it of r.items) {
        const m = motion(it.w, pos, seed + it.i * 7919, { act: 1.02, restRot: 0.035, beat: c.beat * 0.6 });
        m.blur += exBlur;
        drawWord(g, it.txt, x0 + it.x + it.ww / 2, by, it.fs, m, o, 900);
      }
      y += r.lead;
    }
    g.restore();
  }
  function flat(L) { const out = []; L.forEach((l, li) => l.words.forEach((w, wi) => out.push({ ...w, li, wi }))); return out; }
  function Fisheye(g, w, h, c, o, icons) {
    const s = S(g); if (s.L !== c.L) { s.L = c.L; s.F = flat(c.L); }
    const F = s.F, pos = c.pos;
    let idx = -1; for (let i = 0; i < F.length; i++) { if (F[i].t <= pos) idx = i; else break; }
    if (idx < 0) return;
    const cur = F[idx], f = ease(frac(cur, pos) * 2.5);
    s.smooth = s.smooth == null ? idx : s.smooth + (idx - 1 + f - s.smooth) * Math.min(1, c.dt * 12);
    s.wob = (s.wob || 0) + c.dt;
    const px = Math.min(w, h) * 0.11 * o.size, cy = h / 2;
    g.textBaseline = 'middle';
    for (let k = -4; k <= 4; k++) {
      const i = Math.round(s.smooth) + k; const W = F[i]; if (!W) continue;
      const d = i - s.smooth - 1; // 0 = word being sung
      const bulge = Math.exp(-d * d * 0.8), sc = 0.42 + bulge * (1.0 + c.beat * 0.08);
      const y = cy + Math.sign(d) * Math.pow(Math.abs(d), 0.8) * px * 1.05;
      const m = motion(W, pos, hash(W.w) + i * 7919, { act: 1, s0: 1, beat: c.beat * bulge });
      // the lens: sharp in the middle, softer and dimmer towards the edges, a slight sway off-centre
      m.scale = sc * (1 + (m.beat || 0) * 0.045); m.dx = 0; m.dy = 0;
      m.rot = Math.sin(s.wob * 0.9 + i * 1.7) * 0.035 * (1 - bulge);
      m.blur = Math.min(0.09, Math.abs(d) * 0.022);
      m.alpha = Math.max(0, Math.exp(-d * d * 0.35) * (W.li === cur.li || Math.abs(d) < 1.2 ? 1 : 0.6));
      const txt = icons && W.icon ? `${W.icon} ${W.w}` : W.w;
      g.save(); g.translate(w / 2, y); g.scale(1 + bulge * 0.12, 1); // horizontal bulge = lens
      drawWord(g, txt, 0, 0, px, m, o, 900); g.restore();
    }
  }
  function Visual(g, w, h, c, o) {
    const { L, li, pos } = c, st = stageLine(L, li, pos), line = L[st.i]; if (!line) return;
    const n = line.words.length, px = Math.min(h / (n + 1.5), Math.min(w, h) * 0.09) * o.size, lh = px * 1.12, seed = hash(line.text);
    g.save(); g.textBaseline = 'middle';
    const exBlur = exitStage(g, w, h, st.exit);
    line.words.forEach((W, k) => {
      const m = motion(W, pos, seed + k * 7919, { act: 1.1, s0: 0.6, beat: c.beat }); m.blur += exBlur;
      const y = h / 2 - ((n - 1) * lh) / 2 + k * lh;
      drawWord(g, W.w, w / 2, y, px, m, o, 800);
      if (W.icon && m.a > 0) {
        g.save(); g.globalAlpha *= m.alpha; g.font = font(o, px, 800); const tw = g.measureText(W.w).width * m.scale;
        g.font = font(o, px * 0.8, 400); g.textAlign = 'center'; g.fillText(W.icon, w / 2 - tw / 2 - px * 0.7, y + m.dy * px); g.restore();
      }
    });
    g.restore();
  }

  /* ================= MOTION ================= */
  // An editor that types the song: the view scrolls smoothly, the caret glides, fresh letters flash as they land,
  // the rest of the line waits as faint "autocomplete" ghost text, and the caret pulses with the beat.
  function Codestyle(g, w, h, c, o, icons) {
    const s = S(g), { L, li, pos } = c, show = 7, first = Math.max(0, li - show + 1);
    let px = Math.max(10, Math.min(w, h) * 0.036 * o.size);
    const mono = (p) => `500 ${p}px Consolas, "Cascadia Code", monospace`;
    g.font = mono(px);
    let longest = 0;
    for (let i = first; i <= li; i++) if (L[i]) longest = Math.max(longest, g.measureText(`999 lyric[${i}] = "${L[i].words.map((x) => x.w).join(' ')}";  // ✨✨`).width);
    if (longest > w * 0.88) px = Math.max(8, px * (w * 0.88) / longest);
    const lh = px * 1.6;
    g.font = mono(px); g.textBaseline = 'middle'; g.textAlign = 'left';
    const x0 = w * 0.05, gut = px * 3.2;
    const sp = spring((pos - L[li].t) * 0.9), rowsN = Math.min(show, li + 1);
    const shift = li === 0 ? 0 : li + 1 > show ? lh : lh / 2;
    let y = h / 2 - ((rowsN - 1) * lh) / 2 + (1 - sp) * shift;
    const from = li + 1 > show && sp < 1 ? first - 1 : first;
    if (from < first) y -= lh;
    // the current line's highlight bar fades in, like an editor's cursor line
    g.fillStyle = rgba(o.hl, 0.07 * sp); g.fillRect(0, y + (li - from) * lh - lh / 2, w, lh);
    for (let i = from; i <= li; i++) {
      const line = L[i]; if (!line) { y += lh; continue; }
      const isCur = i === li, cjk = line.words.some((x) => x.cjk);
      const clean = line.words.map((x) => x.w).join(cjk ? '' : ' ');
      g.save();
      g.globalAlpha = (isCur ? 1 : 0.42 + 0.12 * (i - first) / show) * (i < first ? 1 - sp : 1);
      if (!isCur) setBlur(g, Math.min(1.2, (li - i) * 0.18));
      g.fillStyle = isCur ? mix(o.sec, o.hl, c.beat * 0.8) : o.sec; g.fillText(String(i + 1).padStart(3, ' '), x0, y);
      let x = x0 + gut;
      const seg = (t, col) => { g.fillStyle = col; g.fillText(t, x, y); x += g.measureText(t).width; };
      seg('lyric', '#c792ea'); seg('[', o.sec); seg(String(i), '#f78c6c'); seg('] = ', o.sec); seg('"', '#c3e88d');
      if (!isCur) { seg(clean, '#c3e88d'); seg('";', '#c3e88d'); }
      else {
        // letter timings across the line; each letter lands with a short flash
        const chars = []; line.words.forEach((W, k) => { const n = [...W.w].length; [...W.w].forEach((ch, j) => chars.push({ ch, t: W.t + (j / n) * (W.end - W.t) })); if (!cjk && k < line.words.length - 1) chars.push({ ch: ' ', t: W.end }); });
        let caretX = x, typedAll = true, lastT = -9;
        for (const C of chars) {
          const cw = g.measureText(C.ch).width, age = pos - C.t;
          if (age < 0) { g.fillStyle = rgba(o.sec, 0.32); g.fillText(C.ch, x, y); typedAll = false; x += cw; continue; } // ghost text
          const fl = Math.max(0, 1 - age / 0.45);
          g.fillStyle = fl > 0 ? mix('#c3e88d', '#ffffff', fl) : o.hl;
          if (fl > 0) { g.shadowColor = o.hl; g.shadowBlur = px * 0.8 * fl; }
          g.fillText(C.ch, x, y - fl * px * 0.12); g.shadowBlur = 0;
          x += cw; caretX = x; lastT = C.t;
        }
        if (typedAll) seg('";', '#c3e88d');
        if (icons) { const ic = line.words.filter((W) => W.icon && W.t <= pos).map((W) => W.icon).join(' '); if (ic) seg('  // ' + ic, '#546e7a'); }
        // caret glides to where the typing is; solid while typing, blinking when idle, swelling on the beat
        s.cx = s.cx == null || s.li !== li ? caretX : s.cx + (caretX - s.cx) * Math.min(1, c.dt * 18); s.li = li;
        const idle = pos - lastT > 0.6;
        if (!idle || Math.floor(performance.now() / 450) % 2 === 0) {
          const cwid = px * (0.14 + c.beat * 0.14); // a thin insert caret, so the ghost text after it stays readable g.fillStyle = '#ff3b4e'; g.shadowColor = '#ff3b4e'; g.shadowBlur = px * (0.4 + c.beat);
          g.fillRect(s.cx + 2, y - px * 0.6, cwid, px * 1.2); g.shadowBlur = 0;
        }
      }
      setBlur(g, 0); g.restore();
      y += lh;
    }
  }
  // A line that grows across the screen: curved branches, a glowing tip, nodes that pop with a ripple,
  // the next couple of nodes waiting as faint dots, older branches fading out with age.
  function Branches(g, w, h, c, o) {
    const s = S(g), { L, li, pos } = c;
    if (s.L !== L) {
      s.L = L; s.nodes = []; const r = rng(hash(L.map((x) => x.text).join('|')) || 7); let x = 0, y = 0, dir = 0;
      L.forEach((line, i) => { dir += (r() - 0.5) * 1.6; line.words.forEach((W, k) => { const step = 70 + r() * 40; dir += (r() - 0.5) * 0.5; x += Math.cos(dir) * step; y += Math.sin(dir) * step * 0.7; s.nodes.push({ x, y, W, li: i, k, bend: (r() - 0.5) * 0.5 }); }); });
      s.cam = null;
    }
    const sc = o.size * Math.min(w, h) / 600 * (1 + c.beat * 0.02);
    const nodes = s.nodes; let last = null;
    for (const n of nodes) if (n.W.t <= pos) last = n;
    if (!last) return;
    s.cam = s.cam ? { x: s.cam.x + (last.x - s.cam.x) * Math.min(1, c.dt * 2.2), y: s.cam.y + (last.y - s.cam.y) * Math.min(1, c.dt * 2.2) } : { x: last.x, y: last.y };
    g.save(); g.translate(w / 2 - s.cam.x * sc, h / 2 - s.cam.y * sc); g.scale(sc, sc);
    g.lineCap = 'round';
    const ageA = (n) => [1, 0.42, 0.2, 0.08][li - n.li] || 0;
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1], b = nodes[i]; if (b.li < li - 3 || a.li > li) continue;
      const on = b.li === li, waiting = b.W.t > pos;
      if (waiting && !(on && b.k <= (last.li === li ? last.k : -1) + 2)) continue;
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, cx = mx - (b.y - a.y) * b.bend, cy = my + (b.x - a.x) * b.bend;
      if (waiting) { // the road ahead, faint and dotted
        g.setLineDash([3, 7]); g.strokeStyle = rgba(o.sec, 0.35); g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(cx, cy, b.x, b.y); g.stroke(); g.setLineDash([]);
        continue;
      }
      const p = smooth((pos - b.W.t) / 0.3);
      // partial quadratic (de Casteljau) so the branch really grows along its curve
      const q1x = a.x + (cx - a.x) * p, q1y = a.y + (cy - a.y) * p, ex = q1x + ((cx + (b.x - cx) * p) - q1x) * p, ey = q1y + ((cy + (b.y - cy) * p) - q1y) * p;
      g.globalAlpha = ageA(b); g.strokeStyle = on ? o.hl : o.sec; g.lineWidth = on ? 3 : 2;
      if (on) { g.shadowColor = o.hl; g.shadowBlur = 10; }
      g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(q1x, q1y, ex, ey); g.stroke(); g.shadowBlur = 0;
      if (p < 1) { g.fillStyle = '#fff'; g.shadowColor = o.hl; g.shadowBlur = 22; g.beginPath(); g.arc(ex, ey, 4.5, 0, 7); g.fill(); g.shadowBlur = 0; }
    }
    g.globalAlpha = 1; g.textBaseline = 'bottom';
    for (const n of nodes) {
      if (n.li < li - 3 || n.li > li) continue;
      const on = n.li === li, age = pos - n.W.t;
      if (age < 0) { if (on && n.k <= (last.li === li ? last.k : -1) + 2) { g.globalAlpha = 0.25; g.fillStyle = o.sec; g.beginPath(); g.arc(n.x, n.y, 3, 0, 7); g.fill(); } continue; }
      const pop = spring(age * 1.2);
      g.globalAlpha = ageA(n);
      if (on && age < 0.7) { g.strokeStyle = rgba(o.hl, 1 - age / 0.7); g.lineWidth = 2; g.beginPath(); g.arc(n.x, n.y, 6 + age * 46, 0, 7); g.stroke(); }
      g.fillStyle = on ? o.hl : o.sec; g.shadowColor = o.hl; g.shadowBlur = on ? 14 + c.beat * 16 : 0;
      g.beginPath(); g.arc(n.x, n.y, Math.max(0.1, (6 + (on ? c.beat * 3 : 0)) * pop), 0, 7); g.fill(); g.shadowBlur = 0;
      const m = motion(n.W, pos, hash(n.W.w) + n.k * 7919 + n.li, { act: 1.08, s0: 0.5, beat: on ? c.beat : 0 });
      m.alpha *= ageA(n); drawWord(g, n.W.w, n.x, n.y - 14, 26, m, o, 700);
    }
    g.restore(); g.globalAlpha = 1;
  }
  // A spider web that slowly turns and breathes. Each word spins a new strand (the spider runs at its tip),
  // older rings glide inward and fade, threads tremble on the beat, dew glints where they meet.
  function Web(g, w, h, c, o) {
    const s = S(g); s.rot = (s.rot || 0) + c.dt * 0.04;
    const { L, li, pos } = c, R = Math.min(w, h) * 0.4 * o.size, spokes = 12, t = performance.now() / 1000;
    const glide = 1 - spring(pos - L[li].t);
    g.save(); g.translate(w / 2, h / 2); g.rotate(s.rot);
    g.strokeStyle = rgba(o.sec, 0.35); g.lineWidth = 1;
    for (let k = 0; k < spokes; k++) {
      const a = (k / spokes) * Math.PI * 2, wob = Math.sin(t * 3 + k * 1.3) * R * 0.025 * (0.3 + c.beat);
      const ex = Math.cos(a) * R, ey = Math.sin(a) * R, mx = ex / 2 - Math.sin(a) * wob, my = ey / 2 + Math.cos(a) * wob;
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
    }
    for (let d = 4; d >= 0; d--) {
      const line = L[li - d]; if (!line) continue;
      const dd = d ? d - glide : 0, r = R * (0.92 - dd * 0.2); if (r < R * 0.1) continue;
      const fade = d ? Math.max(0, 1 - dd * 0.3) : 1, n = line.words.length;
      line.words.forEach((W, k) => {
        if (W.t > pos) return;
        const a0 = (k / n) * Math.PI * 2 - Math.PI / 2, a1 = ((k + 1) / n) * Math.PI * 2 - Math.PI / 2;
        const p = d ? 1 : smooth((pos - W.t) / 0.35), sag = 0.9 - (d ? 0 : c.beat * 0.03) + Math.sin(t * 2 + k) * 0.01;
        const x0 = Math.cos(a0) * r, y0 = Math.sin(a0) * r, x1 = Math.cos(a1) * r, y1 = Math.sin(a1) * r;
        const qx = Math.cos((a0 + a1) / 2) * r * sag, qy = Math.sin((a0 + a1) / 2) * r * sag;
        const q1x = x0 + (qx - x0) * p, q1y = y0 + (qy - y0) * p, ex = q1x + ((qx + (x1 - qx) * p) - q1x) * p, ey = q1y + ((qy + (y1 - qy) * p) - q1y) * p;
        g.globalAlpha = fade; g.strokeStyle = d ? rgba(o.sec, 0.55) : o.hl; g.lineWidth = d ? 1.2 : 2.2;
        if (!d) { g.shadowColor = o.hl; g.shadowBlur = 8 + c.beat * 10; }
        g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(q1x, q1y, ex, ey); g.stroke(); g.shadowBlur = 0;
        const dew = 0.5 + 0.5 * Math.sin(t * 2.4 + k * 2.1 + d);
        g.fillStyle = rgba('#ffffff', (0.25 + 0.5 * dew) * fade); g.beginPath(); g.arc(x0, y0, 1.6 + dew, 0, 7); g.fill();
        if (!d && p < 1) { g.fillStyle = '#fff'; g.shadowColor = o.hl; g.shadowBlur = 16; g.beginPath(); g.arc(ex, ey, 3.5, 0, 7); g.fill(); g.shadowBlur = 0; }
        if (!d) { // the word hangs just outside its strand, kept upright while the web turns
          const am = (a0 + a1) / 2, lx = Math.cos(am) * (r + 26 * o.size), ly = Math.sin(am) * (r + 26 * o.size);
          const m = motion(W, pos, hash(W.w) + k * 7919, { act: 1.1, s0: 0.5, beat: c.beat });
          g.save(); g.translate(lx, ly); g.rotate(-s.rot); g.textBaseline = 'middle'; g.globalAlpha = 1;
          drawWord(g, W.w, 0, 0, Math.min(w, h) * 0.035 * o.size, m, o, 700); g.restore();
        }
      });
    }
    g.restore(); g.globalAlpha = 1;
  }
  // A night sky: stars drift and twinkle (brighter on the beat), each word ignites a star with a starburst,
  // comets draw the lines between them, the upcoming stars wait dimly, and the old constellation floats away.
  function Constellation(g, w, h, c, o) {
    const s = S(g), { L, li, pos } = c, t = performance.now() / 1000;
    if (!s.bg || s.bw !== w || s.bh !== h) { s.bw = w; s.bh = h; const r = rng(42); s.bg = Array.from({ length: 160 }, () => ({ x: r() * w, y: r() * h, z: r() })); }
    for (const st of s.bg) {
      const x = (st.x + t * (2 + st.z * 6)) % w, tw = 0.6 + 0.4 * Math.sin(t * 1.4 + st.x);
      g.fillStyle = rgba('#ffffff', Math.min(1, (0.12 + st.z * 0.4 * tw) * (1 + c.beat * 0.8 * st.z))); g.fillRect(x, st.y, 1.1 + st.z, 1.1 + st.z);
    }
    const lay = (line, i) => { const r = rng(hash(line.text) + i), n = line.words.length; return line.words.map((W, k) => ({ W, k, x: w * (0.12 + (k / Math.max(1, n - 1)) * 0.76) + (r() - 0.5) * w * 0.06, y: h * (0.3 + r() * 0.4), up: 0.5 + r() })); };
    for (let d = 1; d >= 0; d--) {
      const line = L[li - d]; if (!line) continue;
      const pts = lay(line, li - d), gone = d ? smooth((pos - L[li].t) / 1.4) : 0; if (gone >= 1) continue;
      g.save(); g.globalAlpha = 1 - gone; if (gone) setBlur(g, gone * 3);
      const lift = (p) => -gone * h * 0.08 * p.up;
      for (let k = 1; k < pts.length; k++) {
        const A = pts[k - 1], B = pts[k];
        if (B.W.t > pos) { if (!d) { g.setLineDash([2, 8]); g.strokeStyle = rgba(o.sec, 0.25); g.lineWidth = 1; g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke(); g.setLineDash([]); } continue; }
        const p = smooth((pos - B.W.t) / 0.4), ex = A.x + (B.x - A.x) * p, ey = A.y + lift(A) + (B.y + lift(B) - A.y - lift(A)) * p;
        g.strokeStyle = rgba(o.hl, 0.6); g.lineWidth = 1.4; g.beginPath(); g.moveTo(A.x, A.y + lift(A)); g.lineTo(ex, ey); g.stroke();
        if (p < 1) { g.fillStyle = '#fff'; g.shadowColor = o.hl; g.shadowBlur = 18; g.beginPath(); g.arc(ex, ey, 3, 0, 7); g.fill(); g.shadowBlur = 0; }
      }
      for (const p of pts) {
        const age = pos - p.W.t, y = p.y + lift(p);
        if (age < 0) { if (!d) { g.fillStyle = rgba('#ffffff', 0.22); g.beginPath(); g.arc(p.x, y, 1.8, 0, 7); g.fill(); } continue; }
        const pop = spring(age * 1.2), burst = flare(age / 0.9), core = (2.5 + 2.5 * pop) * (1 + c.beat * 0.35);
        if (burst > 0.01) { // four-point starburst
          g.strokeStyle = rgba('#ffffff', burst * 0.9); g.lineWidth = 1.2; const L2 = 8 + 26 * burst;
          g.beginPath(); g.moveTo(p.x - L2, y); g.lineTo(p.x + L2, y); g.moveTo(p.x, y - L2); g.lineTo(p.x, y + L2); g.stroke();
        }
        g.fillStyle = '#fff'; g.shadowColor = o.hl; g.shadowBlur = 12 + 14 * pop + c.beat * 12; g.beginPath(); g.arc(p.x, y, core, 0, 7); g.fill(); g.shadowBlur = 0;
        const m = motion(p.W, pos, hash(p.W.w) + p.k * 7919, { act: 1.06, s0: 0.6, beat: d ? 0 : c.beat });
        g.textBaseline = 'top'; drawWord(g, p.W.w, p.x, y + 12, Math.min(w, h) * 0.038 * o.size, m, o, 600);
      }
      setBlur(g, 0); g.restore();
    }
    g.globalAlpha = 1;
  }

  /* ================= NATIVE DESIGN (keep their own colours) ================= */
  // words that light up one by one, each easing from dim to bright with a tiny lift
  function words(g, line, pos, x, y, maxW, px, cOn, cOff, align = 'left') {
    g.font = `600 ${px}px "Segoe UI", "Microsoft JhengHei", sans-serif`; g.textBaseline = 'top'; g.textAlign = 'left';
    const R = rows(g, line.words, maxW), lh = px * 1.3, base = g.globalAlpha;
    R.forEach((r, ri) => r.items.forEach((it) => {
      const k = smooth((pos - it.w.t) / 0.18), X = (align === 'right' ? x - r.width : x) + it.x, Y = y + ri * lh;
      g.globalAlpha = base; g.fillStyle = cOff; if (k < 1) g.fillText(it.w.w, X, Y);
      if (k > 0) { g.globalAlpha = base * k; g.fillStyle = cOn; g.fillText(it.w.w, X, Y - (1 - k) * px * 0.12); }
    }));
    g.globalAlpha = base;
    return { h: R.length * lh, w: Math.max(...R.map((r) => r.width), 0) };
  }
  // A group chat in the song's colours, a nod to the chat mode of Echora (a friend's player). The song title opens
  // the chat, a few regulars take turns, every bubble types itself out letter by letter and widens as it goes,
  // the line being sung sits a little larger with a light sweeping across it, the time and the odd reaction land
  // once a line is done, someone starts typing before the next line, and the next two lines wait at the bottom.
  const CAST = ['🎤', '🎧', '🎸', '🎹', '🥁'], REACT = ['❤️', '🔥', '😭', '✨', '👏', '🥹'];
  const lum = (c) => { const v = toRgb(c); return v ? (0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2]) / 255 : 0.5; };
  const mmss = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
  function chatWho(line, i) { // stable per song: who says each line
    const r = rng(hash(line.text) + i * 31);
    const me = i % 3 === 2; // you answer every third line, the others take turns in between
    return { me, who: me ? -1 : (Math.floor(i / 3) * 2 + i % 3 + Math.floor(r() * 2) * 2) % 5, react: r() < 0.28 ? REACT[Math.floor(r() * REACT.length)] : null };
  }
  function chatLayout(g, line, px, maxW) { // characters with their own reveal times and positions, wrapped like the bubble
    g.font = `600 ${px}px "Segoe UI", "Microsoft JhengHei", sans-serif`;
    const R = rows(g, line.words, maxW), ch = [];
    R.forEach((r, ri) => r.items.forEach((it, k) => {
      const cs = [...it.w.w], n = cs.length; let pre = '';
      cs.forEach((c, j) => { const x = it.x + g.measureText(pre).width; pre += c; ch.push({ c, ri, x, w: g.measureText(pre).width - (x - it.x), t: it.w.t + (j / n) * Math.max(0.05, it.w.end - it.w.t) }); });
    }));
    return { R, ch, rowsN: R.length };
  }
  function Messages(g, w, h, c, o) {
    const s = S(g), { L, li, pos } = c, t = performance.now() / 1000;
    const px = Math.max(13, Math.min(w, h) * 0.04 * o.size), pad = px * 0.8, lh = px * 1.32, maxW = Math.min(w * 0.6, px * 22), gap = px * 0.7, av = px * 1.05;
    if (!s.lay || s.lay.L !== L || s.lay.px !== px || s.lay.mw !== maxW) s.lay = { L, px, mw: maxW, m: new Map() };
    const lay = (i) => { if (!s.lay.m.has(i)) s.lay.m.set(i, chatLayout(g, L[i], px, maxW)); return s.lay.m.get(i); };
    const leftBg = mix(o.hl, '#24242a', 0.62), rightBg = mix(o.hl, '#ffffff', 0.05);
    const ink = (bg) => (lum(bg) > 0.62 ? '#1b1b20' : '#ffffff');
    const face = (who) => `hsl(${(hash('cast' + who) % 360)} 55% 52%)`;
    // the next two lines, quietly at the bottom
    const prevH = px * 2.8;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    [1, 2].forEach((k) => { const nx = L[li + k]; if (!nx) return; g.globalAlpha = k === 1 ? 0.42 : 0.22; g.fillStyle = o.text; g.font = font(o, px * 0.72, 600); g.fillText(nx.text.replace(/<[^>]+>/g, ''), w / 2, h - prevH + (k - 0.5) * px * 1.05); });
    g.globalAlpha = 1;
    let y = h - prevH - px * 0.6;
    const avatar = (x, yb, who, me, a) => {
      g.save(); g.globalAlpha *= a; const cx = x, cy = yb - av;
      g.fillStyle = me ? mix(o.hl, '#000000', 0.38) : face(who); g.beginPath(); g.arc(cx, cy, av, 0, 7); g.fill();
      g.font = `${av * 1.05}px "Segoe UI Emoji", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
      g.fillText(me ? '♪' : CAST[who % CAST.length], cx, cy + av * 0.05); g.restore();
    };
    const bubble = (x, yb, bw, bh, me, bg, k, a, glow) => {
      g.save(); const ox = me ? x + bw : x; g.translate(ox, yb); g.scale(k, k); g.translate(-ox, -yb); g.globalAlpha *= a;
      if (glow > 0.02) { g.shadowColor = rgba(o.hl, 0.55); g.shadowBlur = px * 0.55 * glow; }
      g.fillStyle = bg; roundRect(g, x, yb - bh, bw, bh, Math.min(px * 1.1, bh / 2)); g.fill(); g.shadowBlur = 0;
      return () => g.restore();
    };
    // someone is typing the next line
    const nx = L[li + 1], cur = L[li], curEnd = cur.words.at(-1).end;
    if (nx && pos > curEnd && nx.t - pos < 1.3 && nx.t - pos > 0) {
      const W = chatWho(nx, li + 1), k = spring((1.3 - (nx.t - pos)) * 1.4), bw = px * 3.4, bh = px * 2.1;
      const x = W.me ? w - av * 2 - px * 1.4 - bw : av * 2 + px * 1.4;
      const done = bubble(x, y, bw, bh, W.me, W.me ? rightBg : leftBg, k, 1, 0);
      for (let d = 0; d < 3; d++) { const b = Math.max(0, Math.sin(t * 6.5 - d * 0.9)); g.fillStyle = ink(W.me ? rightBg : leftBg); g.globalAlpha = 0.45 + 0.55 * b; g.beginPath(); g.arc(x + bw * (0.3 + d * 0.2), y - bh / 2 - b * px * 0.22, px * 0.17, 0, 7); g.fill(); }
      done(); avatar(W.me ? w - av - px * 0.6 : av + px * 0.6, y, W.who, W.me, k);
      y -= (bh + gap) * k;
    }
    for (let i = li; i >= -1 && y > 0; i--) {
      if (i === -1) { // the chat opens with the song
        if (!c.title) break;
        g.font = `600 ${px * 0.85}px "Segoe UI", "Microsoft JhengHei", sans-serif`;
        const txt = '🎵 ' + c.title, bw = Math.min(maxW, g.measureText(txt).width) + pad * 2, bh = px * 0.85 * 1.32 + pad * 1.2, x = w - av * 2 - px * 1.4 - bw;
        const fadeTop = smooth((y - bh) / (px * 4));
        const done = bubble(x, y, bw, bh, true, rightBg, 1, 0.8 * fadeTop, 0);
        g.fillStyle = ink(rightBg); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, x + pad, y - bh / 2, maxW); done();
        break;
      }
      const line = L[i], W = chatWho(line, i), Ly = lay(i), end = line.words.at(-1).end;
      const isCur = i === li, sizeT = pos + 0.2; // the bubble widens a moment before each letter appears
      // bubble size from the letters revealed so far
      let rowsOn = 0; const rowW = [];
      for (const C of Ly.ch) { if (C.t > sizeT) break; const f = smooth((sizeT - C.t) / 0.12); rowW[C.ri] = Math.max(rowW[C.ri] || 0, C.x + C.w * f); rowsOn = C.ri + 1; }
      if (!rowsOn) { rowsOn = 1; rowW[0] = px * 0.6; }
      const bw = Math.max(...rowW.filter((v) => v != null)) + pad * 2, bh = rowsOn * lh + pad * 1.1;
      const bg = W.me ? rightBg : leftBg, inkC = ink(bg);
      // the line being sung is a little larger; it settles back once the next one starts
      const big = spring((pos - line.t) * 1.2) - (isCur ? 0 : spring((pos - (L[i + 1] ? L[i + 1].t : end)) * 1.2));
      const k = 1 + 0.12 * Math.max(0, Math.min(1.05, big)) + (isCur ? c.beat * 0.02 : 0);
      const x = W.me ? w - av * 2 - px * 1.4 - bw : av * 2 + px * 1.4;
      const fadeTop = smooth((y - bh * k) / (px * 4)), a = Math.min(1, (pos - line.t + 0.25) / 0.15) * fadeTop;
      const done = bubble(x, y, bw, bh, W.me, bg, k, a, isCur ? 0.35 + c.beat * 0.6 : 0);
      if (isCur) { // a soft light sweeping across the bubble
        g.save(); roundRect(g, x, y - bh, bw, bh, Math.min(px * 1.1, bh / 2)); g.clip();
        const sx = x - bw + ((t * 0.45) % 1) * bw * 3, gr = g.createLinearGradient(sx, y - bh, sx + bw * 0.5, y);
        gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(x, y - bh, bw, bh); g.restore();
      }
      g.font = `600 ${px}px "Segoe UI", "Microsoft JhengHei", sans-serif`; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillStyle = inkC;
      const top = y - bh + pad * 0.55, base = g.globalAlpha;
      for (const C of Ly.ch) { const f = smooth((pos - C.t) / 0.15); if (f <= 0) break; g.globalAlpha = base * f; g.fillText(C.c, x + pad + C.x, top + C.ri * lh + (1 - f) * px * 0.18); }
      g.globalAlpha = base;
      done();
      avatar(W.me ? w - av - px * 0.6 : av + px * 0.6, y, W.who, W.me, a);
      const after = smooth((pos - end) / 0.3);
      if (after > 0) { // time stamp, then maybe a reaction
        g.save(); g.globalAlpha = after * 0.5 * fadeTop; g.fillStyle = o.text; g.font = `500 ${px * 0.6}px "Segoe UI", sans-serif`; g.textBaseline = 'bottom';
        g.textAlign = W.me ? 'right' : 'left'; g.fillText(mmss(line.t), W.me ? x + bw - bw * k - px * 0.4 : x + bw * k + px * 0.4, y); g.restore();
        if (W.react) {
          const rk = spring((pos - end - 0.25) * 1.5);
          if (rk > 0.01) { const rx = W.me ? x + bw - bw * k : x + bw * k, ry = y - bh * k;
            g.save(); g.translate(rx, ry); g.scale(rk, rk); g.globalAlpha = fadeTop; g.fillStyle = mix(bg, '#000000', 0.25); g.beginPath(); g.arc(0, 0, px * 0.78, 0, 7); g.fill();
            g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.stroke(); g.font = `${px * 0.85}px "Segoe UI Emoji", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(W.react, 0, px * 0.05); g.restore(); }
        }
      }
      y -= bh * k + gap;
    }
    g.globalAlpha = 1;
  }
  // A payments feed: the new row slides in and pushes the list down, its amount counts up, a spinner
  // turns into a check mark that pops, the avatar bounces in.
  function Money(g, w, h, c, o) {
    const { L, li, pos } = c, px = Math.max(12, Math.min(w, h) * 0.036 * o.size), tIn = pos - L[li].t, sp = spring(tIn * 1.1);
    g.fillStyle = '#ffffff'; g.font = `700 ${px * 1.4}px "Segoe UI", sans-serif`; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText('Activity', px, px * 0.6);
    let y = px * 3;
    for (let i = li; i >= 0 && y < h; i--) {
      const line = L[i], r = rng(hash(line.text)), amt = 5 + r() * 240, incoming = r() > 0.6, isNew = i === li;
      g.font = `600 ${px}px "Segoe UI", "Microsoft JhengHei", sans-serif`;
      const textH = rows(g, line.words, w - px * 11).length * px * 1.3, rowH = Math.max(px * 3.6, textH + px * 2.5);
      g.save();
      if (isNew) { g.translate(0, -(1 - sp) * rowH * 0.6); g.globalAlpha = Math.min(1, tIn / 0.2); }
      g.fillStyle = isNew ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.03)'; roundRect(g, px * 0.5, y, w - px, rowH - px * 0.4, px * 0.7); g.fill();
      const ini = (line.words[0] ? line.words[0].w[0] : '♪').toUpperCase(), cy = y + rowH / 2 - px * 0.2, av = isNew ? spring(tIn * 1.4) : 1;
      g.fillStyle = `hsl(${hash(line.text) % 360} 70% 55%)`; g.beginPath(); g.arc(px * 2.2, cy, Math.max(0.1, px * 1.1 * av), 0, 7); g.fill();
      g.fillStyle = '#fff'; g.font = `700 ${px}px "Segoe UI", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ini, px * 2.2, cy);
      words(g, { words: line.words }, pos, px * 4, y + px * 0.55, w - px * 11, px, '#ffffff', 'rgba(255,255,255,.35)');
      g.font = `500 ${px * 0.8}px "Segoe UI", sans-serif`; g.textAlign = 'left'; g.textBaseline = 'bottom';
      const done = !isNew || tIn > 1.2, sy = y + rowH - px * 0.7;
      if (done) {
        const ck = isNew ? spring((tIn - 1.2) * 1.6) : 1;
        g.save(); g.translate(px * 4.4, sy - px * 0.4); g.scale(ck, ck); g.strokeStyle = '#30d158'; g.lineWidth = px * 0.16; g.lineCap = 'round';
        g.beginPath(); g.moveTo(-px * 0.3, 0); g.lineTo(-px * 0.08, px * 0.22); g.lineTo(px * 0.32, -px * 0.25); g.stroke(); g.restore();
        g.fillStyle = 'rgba(255,255,255,.5)'; g.fillText('Completed', px * 5, sy);
      } else {
        const a = performance.now() / 120; g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = px * 0.12; g.beginPath(); g.arc(px * 4.4, sy - px * 0.4, px * 0.3, a, a + 4.2); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.5)'; g.fillText('Pending · now', px * 5, sy);
      }
      const shown = isNew ? amt * smooth(tIn / 0.9) : amt;
      g.font = `700 ${px * 1.05}px "Segoe UI", sans-serif`; g.textAlign = 'right'; g.textBaseline = 'middle';
      g.fillStyle = incoming ? '#30d158' : '#ffffff'; g.fillText(`${incoming ? '+' : '−'}$${shown.toFixed(2)}`, w - px * 1.2, cy);
      g.restore();
      y += isNew ? rowH * sp : rowH;
    }
    g.globalAlpha = 1;
  }
  // A walk on a map: each line's pin drops in with a bounce and a ripple, the road ahead is a moving dashed
  // line, your dot breathes (and pulses on the beat), the label card springs up from the bottom.
  function MapWalk(g, w, h, c, o) {
    const s = S(g), { L, li, pos } = c, t = performance.now() / 1000;
    if (s.L !== L) {
      s.L = L; const r = rng(hash(L.map((x) => x.text).join('|')) || 3); let x = 0, y = 0; s.path = [{ x, y }];
      L.forEach(() => { const steps = 2 + Math.floor(r() * 2); for (let k = 0; k < steps; k++) { if (r() > 0.5) x += (r() > 0.3 ? 1 : -1) * 120; else y += (r() > 0.4 ? -1 : 1) * 120; s.path.push({ x, y }); } s.path[s.path.length - 1].pin = true; });
      s.pins = s.path.filter((p) => p.pin); s.cam = null;
    }
    const line = L[li], pin = s.pins[li] || s.pins[0], tIn = line ? pos - line.t : 9;
    const pinIdx = s.path.indexOf(pin), prevIdx = li > 0 ? s.path.indexOf(s.pins[li - 1]) : 0;
    const prog = line ? Math.min(1, (pos - line.t) / Math.max(0.5, (line.words.at(-1).end - line.t))) : 0;
    const segs = Math.max(1, pinIdx - prevIdx), fi = prevIdx + smooth(prog) * segs, a = s.path[Math.floor(fi)], b = s.path[Math.min(s.path.length - 1, Math.floor(fi) + 1)], ff = fi - Math.floor(fi);
    const me = { x: a.x + (b.x - a.x) * ff, y: a.y + (b.y - a.y) * ff };
    s.cam = s.cam ? { x: s.cam.x + (me.x - s.cam.x) * Math.min(1, c.dt * 3), y: s.cam.y + (me.y - s.cam.y) * Math.min(1, c.dt * 3) } : me;
    const sc = Math.min(w, h) / 520 * o.size;
    g.fillStyle = '#1c1f26'; roundRect(g, 0, 0, w, h, 18); g.fill();
    g.save(); roundRect(g, 0, 0, w, h, 18); g.clip();
    g.translate(w / 2 - s.cam.x * sc, h / 2 - s.cam.y * sc); g.scale(sc, sc);
    const gx0 = Math.floor((s.cam.x - w / sc) / 120) * 120, gy0 = Math.floor((s.cam.y - h / sc) / 120) * 120;
    g.fillStyle = '#2a2f3a'; for (let x = gx0; x < s.cam.x + w / sc; x += 120) for (let y = gy0; y < s.cam.y + h / sc; y += 120) roundRect(g, x + 10, y + 10, 100, 100, 8), g.fill();
    g.strokeStyle = '#3d4452'; g.lineWidth = 2; for (let x = gx0; x < s.cam.x + w / sc; x += 120) { g.beginPath(); g.moveTo(x, gy0); g.lineTo(x, s.cam.y + h / sc); g.stroke(); }
    // road ahead to this line's pin: a dashed line that flows towards it
    g.strokeStyle = 'rgba(10,132,255,.55)'; g.lineWidth = 5; g.lineCap = 'round'; g.setLineDash([2, 12]); g.lineDashOffset = -t * 30;
    g.beginPath(); g.moveTo(me.x, me.y); for (let i = Math.floor(fi) + 1; i <= pinIdx; i++) g.lineTo(s.path[i].x, s.path[i].y); g.stroke(); g.setLineDash([]);
    // walked route
    g.strokeStyle = '#0a84ff'; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath(); g.moveTo(s.path[0].x, s.path[0].y);
    for (let i = 1; i <= Math.floor(fi); i++) g.lineTo(s.path[i].x, s.path[i].y); g.lineTo(me.x, me.y); g.stroke();
    s.pins.forEach((p, i) => {
      if (i > li) return;
      const dt = i === li ? tIn : 9, drop = -(1 - spring(dt * 1.3)) * 70;
      if (dt < 0.9) { g.strokeStyle = `rgba(255,55,95,${1 - dt / 0.9})`; g.lineWidth = 2; g.beginPath(); g.ellipse(p.x, p.y, 4 + dt * 40, (4 + dt * 40) * 0.45, 0, 0, 7); g.stroke(); }
      g.save(); g.translate(0, drop); g.globalAlpha = Math.min(1, dt / 0.15);
      g.fillStyle = '#ff375f'; g.beginPath(); g.arc(p.x, p.y - 18, 10, 0, 7); g.fill(); g.beginPath(); g.moveTo(p.x - 7, p.y - 13); g.lineTo(p.x, p.y); g.lineTo(p.x + 7, p.y - 13); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x, p.y - 18, 4, 0, 7); g.fill(); g.restore();
    });
    const halo = 16 + 6 * (0.5 + 0.5 * Math.sin(t * 2.5)) + c.beat * 10;
    g.fillStyle = 'rgba(10,132,255,.22)'; g.beginPath(); g.arc(me.x, me.y, halo, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(me.x, me.y, 11, 0, 7); g.fill(); g.fillStyle = '#0a84ff'; g.beginPath(); g.arc(me.x, me.y, 7.5, 0, 7); g.fill();
    g.restore();
    if (line) { // label card springs up
      const px = Math.max(13, Math.min(w, h) * 0.04 * o.size), k = spring(tIn * 1.1);
      g.font = `600 ${px}px "Segoe UI", "Microsoft JhengHei", sans-serif`;
      const R = rows(g, line.words, w * 0.8), bw = Math.max(...R.map((r) => r.width)) + px * 1.6, bh = R.length * px * 1.3 + px * 1.2;
      g.save(); g.translate(0, (1 - k) * (bh + px * 2)); g.globalAlpha = Math.min(1, tIn / 0.15);
      g.fillStyle = 'rgba(28,28,30,.92)'; roundRect(g, (w - bw) / 2, h - bh - px, bw, bh, px * 0.8); g.fill();
      words(g, line, pos, (w - bw) / 2 + px * 0.8, h - bh - px + px * 0.6, w * 0.8, px, '#ffffff', 'rgba(255,255,255,.35)');
      g.restore();
    }
  }
  // A lock screen: each new notification drops in from the top with a spring and comes into focus, the
  // older ones get pushed down and settle into a stack, the clock's colon blinks.
  function Notifications(g, w, h, c, o) {
    const { L, li, pos } = c, px = Math.max(12, Math.min(w, h) * 0.036 * o.size), now = new Date(), tIn = pos - L[li].t, sp = spring(tIn * 1.1);
    g.textAlign = 'center'; g.textBaseline = 'top'; g.fillStyle = 'rgba(255,255,255,.92)';
    g.font = `600 ${px * 1.1}px "Segoe UI", "Microsoft JhengHei", sans-serif`; g.fillText(now.toLocaleDateString('zh-TW', { weekday: 'long', month: 'long', day: 'numeric' }), w / 2, px * 0.6);
    const hh = String(now.getHours()).padStart(2, '0'), mm = String(now.getMinutes()).padStart(2, '0');
    g.font = `700 ${px * 4.2}px "Segoe UI Variable Display", "Segoe UI", sans-serif`; { // the colon blinks without moving the digits
      const full = g.measureText(hh + ':' + mm).width, hw = g.measureText(hh).width, cw2 = g.measureText(':').width, x = w / 2 - full / 2; g.textAlign = 'left';
      g.fillText(hh, x, px * 2); g.fillText(mm, x + hw + cw2, px * 2);
      g.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.cos(performance.now() / 1000 * Math.PI * 2)); g.fillText(':', x + hw, px * 2); g.globalAlpha = 1; g.textAlign = 'center'; }
    let y = px * 7.2; const cw = Math.min(w - px * 2, px * 26), cx = (w - cw) / 2;
    for (let i = li, n = 0; i >= 0 && n < 4; i--, n++) {
      const line = L[i], isNew = i === li;
      if (n === 3) { g.globalAlpha = 0.5; g.fillStyle = 'rgba(60,60,67,.6)'; roundRect(g, cx + px, y, cw - px * 2, px * 1.2, px * 0.6); g.fill(); break; }
      g.font = `600 ${px}px "Segoe UI", "Microsoft JhengHei", sans-serif`;
      const R = rows(g, line.words, cw - px * 5), ch = R.length * px * 1.3 + px * 2.6;
      g.save();
      const depth = isNew ? 0 : n - (1 - sp), shrink = 1 - Math.max(0, depth) * 0.025; // older cards settle back a touch
      g.translate(w / 2, y); g.scale(shrink, shrink); g.translate(-w / 2, -y);
      if (isNew) { g.translate(0, -(1 - sp) * px * 3); g.globalAlpha = Math.min(1, tIn / 0.15); setBlur(g, (1 - smooth(tIn / 0.25)) * 8); }
      else g.globalAlpha = 1 - Math.max(0, depth) * 0.12;
      g.fillStyle = 'rgba(40,40,46,.78)'; roundRect(g, cx, y, cw, ch, px * 1.1); g.fill();
      g.fillStyle = o.hl; roundRect(g, cx + px * 0.8, y + px * 0.8, px * 2.2, px * 2.2, px * 0.55); g.fill();
      g.fillStyle = '#fff'; g.font = `${px * 1.2}px "Segoe UI Emoji"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♪', cx + px * 1.9, y + px * 1.9);
      g.font = `700 ${px * 0.85}px "Segoe UI", sans-serif`; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillStyle = 'rgba(255,255,255,.6)'; g.fillText('WAVELET', cx + px * 3.6, y + px * 0.8);
      g.textAlign = 'right'; g.fillText(isNew ? '現在' : `${Math.max(1, Math.round((pos - line.t) / 60))} 分鐘前`, cx + cw - px * 0.9, y + px * 0.8);
      setBlur(g, 0);
      words(g, line, pos, cx + px * 3.6, y + px * 2.0, cw - px * 5, px, '#ffffff', 'rgba(255,255,255,.35)');
      g.restore();
      y += (ch + px * 0.5) * (isNew ? sp : 1);
    }
    g.globalAlpha = 1;
  }

  /* ---------------- shared by the new features ---------------- */
  const fade = (c, a) => { const v = toRgb(c); return v ? `rgba(${v.join(',')},${a})` : c; };
  // An instrumental gap: from 0.6 s after a line ends until the next line starts, when that gap is at least 4 s.
  function interlude(L, li, pos) {
    const cur = L[li], nx = L[li + 1]; if (!cur || !nx) return null;
    const end = cur.words.at(-1).end; if (nx.t - end < 4 || pos < end + 0.6 || pos >= nx.t) return null;
    return { u: (pos - end) / (nx.t - end), start: end, end: nx.t };
  }
  // Three dots that fill one after another across the gap, breathe (and bump on the beat), then swell and
  // vanish just before the singing comes back, like Apple Music's.
  function drawDots(g, cx, cy, r, it, pos, beat, col) {
    const t = performance.now() / 1000, inn = smooth((pos - it.start - 0.6) / 0.4), toEnd = it.end - pos;
    let k = inn * (1 + 0.1 * Math.sin(t * 2.4) + 0.08 * beat);
    if (toEnd < 0.5) { const e = 1 - toEnd / 0.5; k *= e < 0.5 ? 1 + e * 0.5 : 1.25 * (1 - (e - 0.5) * 2); }
    if (k <= 0.01) return;
    g.save(); g.translate(cx, cy); g.scale(k, k);
    for (let i = 0; i < 3; i++) { const f = Math.max(0, Math.min(1, it.u * 3 - i)); g.fillStyle = fade(col, 0.28 + 0.72 * f); g.beginPath(); g.arc((i - 1) * r * 3.2, 0, r, 0, 7); g.fill(); }
    g.restore();
  }
  // words with a soft karaoke wipe: the sung part bright, the rest dim, the edge feathered
  function wipeWord(g, txt, x, y, ww, f, on, off) {
    if (f <= 0) { g.fillStyle = off; g.fillText(txt, x, y); return; }
    if (f >= 1) { g.fillStyle = on; g.fillText(txt, x, y); return; }
    const gr = g.createLinearGradient(x, 0, x + ww, 0);
    gr.addColorStop(Math.max(0, f - 0.12), on); gr.addColorStop(Math.min(1, f + 0.12), off);
    g.fillStyle = gr; g.fillText(txt, x, y);
  }

  // Apple Music-style scrolling lyrics, the look AMLL, Lyricify and BetterLyrics chase: the whole song as a list,
  // the current line large and lit with a soft karaoke wipe, each word floating up a touch as it is sung, long
  // notes glowing, lines further away smaller, dimmer and out of focus, the list gliding on a spring with a ripple
  // (lines further down follow a moment later), background vocals on a smaller line underneath, and breathing
  // dots in the instrumental gaps.
  function scrollLayout(g, line, w, px, o) {
    const main = line.words.filter((x) => !x.bg), bgw = line.words.filter((x) => x.bg), lh = px * 1.18, bpx = px * 0.58;
    g.font = font(o, px, 800);
    const R = rows(g, main.length ? main : line.words, w * 0.84);
    let B = [];
    if (bgw.length && main.length) { g.font = font(o, bpx, 700); B = rows(g, bgw.map((x) => ({ ...x, w: x.w.replace(/[()（）]/g, '') })).filter((x) => x.w), w * 0.84); }
    const height = R.length * lh + (B.length ? px * 0.2 + B.length * bpx * 1.25 : 0);
    return { R, B, lh, bpx, height, block: height + px * 0.62 };
  }
  function Scroll(g, w, h, c, o) {
    const s = S(g), { L, li, pos } = c, px = Math.min(w * 0.062, h * 0.08) * o.size, x0 = w * 0.07, focus = h * 0.3;
    if (!s.sc || s.sc.L !== L || s.sc.w !== w || s.sc.px !== px || s.sc.font !== o.font) {
      const lay = L.map((line) => scrollLayout(g, line, w, px, o)), cum = []; let acc = 0;
      lay.forEach((l, i) => { cum[i] = acc; acc += l.block; });
      s.sc = { L, w, px, font: o.font, lay, cum }; s.to = null; s.dotsK = 0; s.dotsAt = -1;
    }
    const { lay, cum } = s.sc, it = interlude(L, li, pos), dotsH = px * 1.4;
    // the dots get their own slot under the line that just ended; it opens and closes smoothly
    if (it) s.dotsAt = li;
    s.dotsK += ((it ? 1 : 0) - s.dotsK) * Math.min(1, c.dt * 7);
    const target = cum[li] + (it ? lay[li].block : 0);
    if (s.to == null || Math.abs(target - s.to) > h * 3 || pos < s.t0 - 0.05) { s.from = target; s.to = target; s.t0 = pos; } // first frame or a seek: jump
    else if (target !== s.to) { s.from = s.from + (s.to - s.from) * spring(pos - s.t0); s.to = target; s.t0 = pos; }
    const scrollAt = (delay) => s.from + (s.to - s.from) * spring(Math.max(0, pos - s.t0 - delay));
    g.textBaseline = 'top'; g.textAlign = 'left';
    for (let i = Math.max(0, li - 4); i < Math.min(L.length, li + 9); i++) {
      const d = i - li, l = lay[i], line = L[i];
      let y = focus + cum[i] - scrollAt(Math.max(0, d) * 0.045);
      if (s.dotsAt >= 0 && i > s.dotsAt) y += dotsH * s.dotsK;
      if (y > h + px || y + l.height < -px) continue;
      // how "current" this line is: grows when it starts, fades when the next starts or a gap begins
      let act = 0;
      if (i === li) act = spring((pos - line.t) * 1.3) * (it ? 1 - s.dotsK : 1);
      else if (i === li - 1) act = 1 - spring((pos - L[li].t) * 1.3);
      act = Math.max(0, Math.min(1, act));
      const far = Math.abs(d), sc = 0.9 + 0.1 * act;
      g.save(); g.translate(x0, y); g.scale(sc, sc);
      g.globalAlpha = act + (1 - act) * Math.max(0.1, 0.4 - far * 0.07);
      setBlur(g, (1 - act) * Math.min(5, 0.8 + far * 0.9));
      g.font = font(o, px, 800);
      const lit = i <= li, on = o.text, off = fade(o.text, 0.32);
      l.R.forEach((r, ri) => r.items.forEach((itm) => {
        const W = itm.w, f = i === li ? frac(W, pos) : lit ? 1 : 0, lift = i === li ? -px * 0.045 * smooth(f * 1.6) : 0;
        const held = i === li && W.end - W.t > 0.9 && f > 0 && f < 1;
        if (held) { g.shadowColor = o.hl; g.shadowBlur = px * 0.5; }
        wipeWord(g, W.w, itm.x, ri * l.lh + lift, itm.width, i === li ? f : lit ? 1 : 0, i === li ? on : fade(o.text, 0.85), off);
        g.shadowBlur = 0;
      }));
      if (l.B.length) { // background vocals: smaller, a little softer, with their own timing
        g.font = font(o, l.bpx, 700); g.globalAlpha *= 0.8;
        const by = l.R.length * l.lh + px * 0.2;
        l.B.forEach((r, ri) => r.items.forEach((itm) => wipeWord(g, itm.w.w, itm.x, by + ri * l.bpx * 1.25, itm.width, i === li ? frac(itm.w, pos) : lit ? 1 : 0, on, off)));
      }
      setBlur(g, 0); g.restore();
    }
    if (s.dotsAt >= 0 && s.dotsK > 0.02) {
      const yd = focus + cum[s.dotsAt] + lay[s.dotsAt].block - scrollAt(0) + dotsH * 0.35, gap = it || { u: 1, start: -9, end: pos + 9 };
      g.save(); g.globalAlpha = s.dotsK; drawDots(g, x0 + px * 0.5, yd, px * 0.17, gap, pos, c.beat, o.text); g.restore();
    }
  }

  // Dynamic lyrics island (the idea Lyricify introduced): a black capsule at the top that stretches to fit each
  // line with a little bounce, an equalizer dancing to the music on the left, the line wiping in word by word,
  // the old line sliding up and away, long lines panning to keep the sung word in view, dots in the gaps.
  function Island(g, w, h, c, o) {
    const s = S(g), { L, li, pos } = c, t = performance.now() / 1000;
    const px = Math.max(13, Math.min(w * 0.032, h * 0.11) * o.size), ph = px * 2.2, side = ph * 1.05, it = interlude(L, li, pos), line = L[li];
    g.font = `600 ${px}px "Segoe UI", "Microsoft JhengHei", sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'left';
    const R = rows(g, line.words, 1e9)[0] || { items: [], width: 0 }, maxText = w * 0.9 - side * 2;
    const target = (it ? px * 4 : Math.min(maxText, R.width)) + side * 2;
    s.pw = s.pw == null ? target : s.pw; s.v = s.v || 0; // a springy width
    s.v += ((target - s.pw) * 170 - s.v * 17) * c.dt; s.pw += s.v * c.dt;
    const pw = Math.max(ph, s.pw), x = (w - pw) / 2, y = Math.max(px * 0.5, h * 0.06);
    g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = px; g.fillStyle = '#000'; roundRect(g, x, y, pw, ph, ph / 2); g.fill(); g.restore();
    g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1; roundRect(g, x + 0.5, y + 0.5, pw - 1, ph - 1, ph / 2); g.stroke();
    const cy = y + ph / 2;
    for (let i = 0; i < 4; i++) { // equalizer
      const v = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * (5 + i * 1.7) + i)) * (0.5 + c.beat) + c.beat * 0.3, bh = ph * 0.42 * Math.min(1, v);
      g.fillStyle = o.hl; roundRect(g, x + ph * 0.38 + i * px * 0.32, cy - bh / 2, px * 0.18, bh, px * 0.09); g.fill();
    }
    const nr = px * 0.62 * (1 + c.beat * 0.12); // note badge
    g.fillStyle = fade(o.hl, 0.9); g.beginPath(); g.arc(x + pw - ph * 0.55, cy, nr, 0, 7); g.fill();
    g.fillStyle = '#000'; g.font = `700 ${px * 0.8}px "Segoe UI Symbol", "Segoe UI", sans-serif`; g.textAlign = 'center'; g.fillText('♪', x + pw - ph * 0.55, cy + px * 0.03); g.textAlign = 'left';
    const ax = x + side, aw = pw - side * 2;
    g.save(); g.beginPath(); g.rect(ax, y, aw, ph); g.clip();
    if (it) drawDots(g, ax + aw / 2, cy, px * 0.16, it, pos, c.beat, '#ffffff');
    else {
      const k = spring((pos - line.t) * 1.3), drawLine = (ln, dy, alpha, live) => {
        g.font = `600 ${px}px "Segoe UI", "Microsoft JhengHei", sans-serif`;
        const RR = rows(g, ln.words, 1e9)[0]; if (!RR) return;
        let pan = 0; // keep the sung word in view on long lines
        if (RR.width > aw && live) { const cur = RR.items.filter((q) => q.w.t <= pos).at(-1); pan = cur ? Math.max(0, Math.min(RR.width - aw, cur.x + cur.width - aw * 0.7)) : 0; s.pan = s.pan == null ? pan : s.pan + (pan - s.pan) * Math.min(1, c.dt * 6); pan = s.pan; }
        const x1 = RR.width > aw ? ax - pan : ax + (aw - RR.width) / 2;
        g.globalAlpha = alpha;
        RR.items.forEach((q) => wipeWord(g, q.w.w, x1 + q.x, cy + dy, q.width, live ? frac(q.w, pos) : 1, '#ffffff', 'rgba(255,255,255,.35)'));
      };
      if (k < 1 && L[li - 1]) drawLine(L[li - 1], -k * ph * 0.7, 1 - k, false);
      if (s.lastLi !== li) { s.pan = null; s.lastLi = li; }
      drawLine(line, (1 - k) * ph * 0.7, Math.min(1, k * 1.4), true);
    }
    g.restore(); g.globalAlpha = 1;
  }

  const FN = {
    Ship, Fisheye: (g, w, h, c, o) => Fisheye(g, w, h, c, o, false), Visual, 'Fisheye Visual': (g, w, h, c, o) => Fisheye(g, w, h, c, o, true),
    Codestyle: (g, w, h, c, o) => Codestyle(g, w, h, c, o, false), 'Codestyle Visual': (g, w, h, c, o) => Codestyle(g, w, h, c, o, true),
    Branches, Web, Constellation, Messages, Money, Map: MapWalk, Notifications, Poster, Scroll, Island,
  };
  // o: { font, size, text, hl, sec }  src: { lyrics, pos, demo, dt }
  function draw(style, g, w, h, src, o) {
    g.clearRect(0, 0, w, h);
    const tl = timeline(src.lyrics, src.pos, src.demo);
    const loc = locate(tl.L, tl.pos);
    if (loc.li < 0) { // before the first line: show the title quietly
      if (src.title) { g.fillStyle = rgba(o.sec, 0.9); g.font = font(o, Math.min(w, h) * 0.05 * o.size, 600); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♪  ' + src.title, w / 2, h / 2); }
      return tl;
    }
    // the beat: from the music when there is audio, a steady 110 bpm pulse for the demo
    const A = src.audio, beat = A && A.pulse != null ? Math.min(1, A.pulse) : tl.demo ? Math.exp(-((performance.now() / 545) % 1) * 5) : 0;
    const fn = FN[style] || Fisheye, ctx = { L: tl.L, li: loc.li, wi: loc.wi, pos: tl.pos, dt: src.dt || 1 / 60, beat, title: src.title || '' };
    if (NATIVE.has(style)) fn(g, w, h, ctx, o); // phone-screen styles stay put, like the real thing
    else {
      const u = (performance.now() / 7000) % 1, wave = Math.sin(u * Math.PI * 2) * (u < 0.5 ? 1 : 0.45);
      const d = Math.min(w, h) * 0.014, k = 1 + 0.01 * wave;
      g.save(); g.translate(w / 2, h / 2 - wave * d); g.scale(k, k); g.translate(-w / 2, -h / 2);
      const it = /^(Scroll|Messages)$/.test(style) ? null : interlude(tl.L, loc.li, tl.pos);
      const texty = /^(Ship|Poster|Visual|Fisheye|Fisheye Visual)$/.test(style);
      if (it && texty) { const end = it.end - tl.pos; g.globalAlpha = 1 - smooth((tl.pos - it.start - 0.6) / 0.5) * (end < 0.15 ? end / 0.15 : 1); } // the line steps aside completely, so the dots never sit on top of it
      fn(g, w, h, ctx, o); g.globalAlpha = 1;
      if (it) drawDots(g, w / 2, texty ? h / 2 : h - Math.min(w, h) * 0.08, Math.min(w, h) * 0.016 * o.size, it, tl.pos, beat, o.text);
      g.restore();
    }
    return tl;
  }
  return { STYLES, NAMES, NATIVE, draw, build };
})();
