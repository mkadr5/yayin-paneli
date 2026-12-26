// Terminal komutları: çıktı satır satır işin günlüğüne gider; parola yalnızca ortam değişkeniyle geçer.
import { execFileSync, spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { maskele } from './ortak.mjs';

const TABAN = [process.env.PATH, `${homedir()}/.local/bin`, `${homedir()}/.claude/local`, '/opt/homebrew/bin', '/usr/local/bin', `${homedir()}/flutter/bin`, `${homedir()}/development/flutter/bin`, `${homedir()}/fvm/default/bin`, `${homedir()}/.npm-global/bin`].filter(Boolean).join(':');
// Panel çift tıklamayla açılınca .zshrc okunmaz; nvm, flutter ya da claude'un yeri oradan öğrenilir.
let yolu; const YOL = () => { if (yolu) return yolu; yolu = TABAN; if (process.platform === 'darwin') try { const e = execFileSync('/bin/zsh', ['-ilc', 'printf "@@%s" "$PATH"'], { timeout: 10000, stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('@@').at(-1).trim(); if (e.includes('/')) yolu = `${e}:${TABAN}`; } catch { /* taban yol yeter */ } return yolu; };
export function komut(ad, arg, { yer, ortam = {}, yazdir = () => {}, sessiz = false, sinir = 7200000 } = {}) {
  return new Promise((tamam, hata) => {
    const p = spawn(ad, arg, { cwd: yer, env: { ...process.env, CLAUDECODE: undefined, PATH: YOL(), ...ortam }, stdio: ['ignore', 'pipe', 'pipe'] }), satirlar = []; let cikti = '', kalan = '';
    const sayac = setTimeout(() => p.kill('SIGTERM'), sinir), al = (d, ana) => { const m = String(d); if (ana) cikti += m; kalan += m; const l = kalan.split('\n'); kalan = l.pop(); for (const s of l) if (s.trim()) { satirlar.push(s); if (satirlar.length > 4000) satirlar.shift(); if (!sessiz) yazdir(maskele(s)); } };
    p.stdout.on('data', d => al(d, true)); p.stderr.on('data', d => al(d, false));
    p.on('error', h => { clearTimeout(sayac); hata(new Error(h.code === 'ENOENT' ? `"${ad}" komutu bulunamadı. Kurulu mu, PATH içinde mi?` : h.message)); });
    p.on('close', kod => { clearTimeout(sayac); if (kod === 0) return tamam(cikti); const onemli = satirlar.filter(s => /error|exception|failed|hata/i.test(s)).slice(-8), son = onemli.length ? onemli : satirlar.slice(-8); hata(new Error(maskele(`${ad} ${kod === null ? 'süre dolunca durduruldu' : `hata verdi (${kod})`}\n${son.join('\n')}`))); });
  });
}
