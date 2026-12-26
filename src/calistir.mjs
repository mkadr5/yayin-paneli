// İşin ayrı süreci. Durdurulunca çıkış kancaları çalışsın diye SIGTERM normal çıkışa çevrilir.
import { isYurut } from './isler.mjs';
process.on('SIGTERM', () => process.exit(1));
await isYurut(process.argv[2]);
