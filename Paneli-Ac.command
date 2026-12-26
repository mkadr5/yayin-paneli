#!/bin/zsh -l
# Çift tıklayınca paneli başlatır ve tarayıcıda açar. Pencereyi kapatınca panel de kapanır.
cd "$(dirname "$0")"
if ! command -v node >/dev/null; then echo "Node.js kurulu değil. Şimdi açılan sayfadan LTS sürümünü kur, sonra bu dosyaya yeniden çift tıkla."; open "https://nodejs.org/"; read -r; exit 1; fi
if [ "$(node -p 'Number(process.versions.node.split(".")[0])')" -lt 20 ]; then echo "Node.js çok eski ($(node -v)). nodejs.org adresinden yenisini kur."; open "https://nodejs.org/"; read -r; exit 1; fi
# Açık ya da askıda kalmış panel varsa kapat (yalnızca bu panelse).
for p in $(lsof -ti tcp:4747 -sTCP:LISTEN 2>/dev/null); do ps -o command= -p "$p" | grep -q "src/panel.mjs" && kill -9 "$p" 2>/dev/null; done
# Eski sürümün arkada bekleyen süreci yeni panelle çakışmasın.
pkill -f "node --watch.*src/panel.mjs" 2>/dev/null
(sleep 1; open "http://localhost:4747") &
# Panelden "Yeniden başlat" denince 42 koduyla çıkar.
while true; do node src/panel.mjs; [ $? -eq 42 ] || break; done
