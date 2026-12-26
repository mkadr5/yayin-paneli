// Mac bildirimi: iş bitince, sıra sahibine gelince ya da mağaza cevap verince. Yalnızca Mac'te ve Ayarlar'da kapatılmadıysa.
import { ayarlar } from './ortak.mjs';
import { komut } from './komut.mjs';

export function macBildir(oyun, baslik, metin = '', calistir = komut, platform = process.platform) {
  if (platform !== 'darwin' || process.env.YAYIN_SESSIZ || ayarlar().bildirim === false) return false;
  const k = x => String(x ?? '').replace(/\s+/g, ' ').slice(0, 220);
  calistir('/usr/bin/osascript', ['-e', 'on run a', '-e', 'display notification (item 2 of a) with title (item 1 of a) subtitle (item 3 of a)', '-e', 'end run', k(oyun?.ad ?? 'Yayın aracı'), k(metin), k(baslik)], { sessiz: true, sinir: 15000 }).catch(() => {}); return true;
}
// Mağazada sahibini ilgilendiren değişiklikler. "Hazırlanıyor" gibi aracın kendi yaptığı değişiklikler bildirilmez.
const HABER = { IN_REVIEW: 'inceleme başladı', REJECTED: 'reddetti', METADATA_REJECTED: 'mağaza bilgisini reddetti', INVALID_BINARY: 'paketi kabul etmedi', PENDING_DEVELOPER_RELEASE: 'onayladı, yayına alman bekleniyor', READY_FOR_DISTRIBUTION: 'yayında', APPROVED_NOT_PUBLISHED: 'onayladı, yayına alman bekleniyor', PUBLISHED: 'yayında' };
export const magazaHaberi = (magaza, d) => { const h = HABER[d?.kod]; return h && !(magaza === 'play' && d.kanal !== 'production') ? `${magaza === 'apple' ? 'App Store' : 'Google Play'}: ${h}` : null; };
