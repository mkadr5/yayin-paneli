// Onay: macOS'in kendi penceresi (Touch ID ya da Mac parolası). Parola araca hiç gelmez.
// Bu pencere açılmadan mağazaya yazan iş başlamaz; panele istek atan bir program da onu geçemez.
import { komut } from './komut.mjs';

const KOD = `import LocalAuthentication
import Foundation
let c = LAContext()
var h: NSError?
guard c.canEvaluatePolicy(.deviceOwnerAuthentication, error: &h) else { print("yok"); exit(3) }
let s = DispatchSemaphore(value: 0)
var tamam = false
c.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: CommandLine.arguments[1]) { ok, _ in tamam = ok; s.signal() }
s.wait()
print(tamam ? "onay" : "ret")
exit(tamam ? 0 : 2)
`;
export async function insanOnayi(neden, dosyaYaz, calistir = komut, platform = process.platform) {
  if (platform !== 'darwin') throw new Error('Onay penceresi yalnızca Mac’te açılır.');
  const yol = dosyaYaz(KOD);
  try { if ((await calistir('/usr/bin/swift', [yol, neden], { sessiz: true, sinir: 300000 })).trim().endsWith('onay')) return true; }
  catch (h) {
    if (/\(2\)/.test(h.message)) throw new Error('Onay verilmedi; hiçbir şey değişmedi.');
    // Swift yoksa macOS'in yönetici parolası penceresi açılır; çalışan komut boştur.
    try { await calistir('/usr/bin/osascript', ['-e', 'on run a', '-e', 'do shell script "/usr/bin/true" with prompt (item 1 of a) with administrator privileges', '-e', 'end run', neden], { sessiz: true, sinir: 300000 }); return true; } catch { /* aşağıda reddedilir */ }
  }
  throw new Error('Onay verilmedi; hiçbir şey değişmedi.');
}
