// Packs Wavelet into a portable Windows folder + zip to give to someone else:  node tools/pack-win.js
// Output: ../dist/Wavelet (run Wavelet.exe) and ../dist/Wavelet-win64.zip
// Only the app's code and its runtime dependencies go in. Your settings, Spotify login and iPad link
// password live in %APPDATA%\wavelet on this PC and are never copied.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), DIST = path.join(ROOT, '..', 'dist'), OUT = path.join(DIST, 'Wavelet');
const APP = path.join(OUT, 'resources', 'app');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
// 1. the Electron runtime, renamed
fs.cpSync(path.join(ROOT, 'node_modules', 'electron', 'dist'), OUT, { recursive: true });
fs.renameSync(path.join(OUT, 'electron.exe'), path.join(OUT, 'Wavelet.exe'));
fs.rmSync(path.join(OUT, 'resources', 'default_app.asar'), { force: true });
// 2. the app itself
fs.mkdirSync(APP, { recursive: true });
for (const f of ['main.js', 'preload.js', 'native.js', 'media.ps1', 'wavelet.ico', 'README.md']) fs.copyFileSync(path.join(ROOT, f), path.join(APP, f));
fs.cpSync(path.join(ROOT, 'src'), path.join(APP, 'src'), { recursive: true });
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
delete pkg.devDependencies; delete pkg.scripts;
fs.writeFileSync(path.join(APP, 'package.json'), JSON.stringify(pkg, null, 2));
// 3. runtime dependencies only (no Electron, no dev tools)
const list = execFileSync('npm', ['ls', '--omit=dev', '--all', '--parseable'], { cwd: ROOT, encoding: 'utf8', shell: true })
  .split(/\r?\n/).filter((p) => p && path.resolve(p) !== path.resolve(ROOT));
for (const p of list) {
  const rel = path.relative(path.join(ROOT, 'node_modules'), p);
  fs.cpSync(p, path.join(APP, 'node_modules', rel), { recursive: true });
}
// 4. a note for whoever gets it
fs.writeFileSync(path.join(OUT, '使用說明.txt'), [
  'Wavelet 音樂視覺化',
  '',
  '1. 把整個資料夾放到任何地方（例如 文件 或 桌面），不要只拿出 Wavelet.exe。',
  '2. 雙擊 Wavelet.exe。第一次 Windows 可能跳出「Windows 已保護您的電腦」：按「其他資訊」→「仍要執行」。',
  '3. 開起來會出現設定面板；右下角工作列旁也有 Wavelet 圖示，點它可以再打開設定。',
  '4. 播放 Spotify、YouTube 或任何音樂，視覺化和歌詞就會動。',
  '',
  'Spotify 進階功能（精準歌詞時間、iPad 跟隨）：在設定面板的 Spotify 區填入 Client ID 再登入。',
  '  - 用朋友給你的 Client ID：請他先在 Spotify 開發者後台 → User Management 加入你的 Spotify Email。',
  '  - 或自己到 developer.spotify.com 建一個 app，Redirect URI 照設定面板上寫的填。',
  '',
  '移除：直接刪掉這個資料夾，再刪 %APPDATA%\\wavelet（設定存在那裡）。',
  '',
].join('\r\n'));

// 5. zip it
const zip = path.join(DIST, 'Wavelet-win64.zip');
fs.rmSync(zip, { force: true });
execFileSync('powershell.exe', ['-NoProfile', '-Command', `Compress-Archive -Path '${OUT}' -DestinationPath '${zip}' -CompressionLevel Optimal`], { stdio: 'inherit' });
console.log('built', OUT, '\nzip  ', zip, (fs.statSync(zip).size / 1048576).toFixed(0) + ' MB');
