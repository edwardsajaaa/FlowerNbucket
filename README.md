# Mekar 3D — FlowerNbucket

Program animasi bunga interaktif berbasis **WebGL2** murni (100% offline, tanpa dependency eksternal) yang menghidupkan gambar bunga menjadi kelopak 3D yang **mekar otomatis dari kuncup** saat pertama kali dibuka.

## Fitur Utama
- **Animasi Mekar Otomatis** — Keenam kuntum bunga terbuka bergelombang dari kuncup 3D hingga menyatu mulus ke bentuk aslinya.
- **Kamera Orbit 360° Penuh** — Geser layar bebas untuk memutar kamera 360° mengelilingi tangkai bunga, scroll untuk *zoom*, dan tombol **Orbit 3D** untuk rotasi otomatis lembut.
- **3 Mode Visual 3D**
  - **Hologram** (`1`) — Proyektor cincin cahaya *cyan–rose*, kerucut sinar volumetrik, dan kilau prisma *Fresnel*.
  - **Kubah 3D** (`2`) — Bunga abadi di dalam kubah kaca kristal 3D.
  - **Alami** (`3`) — Suasana malam cahaya bulan murni.
- **Interaksi Romantis**
  - **Bisikan di Tiap Bunga** — Klik bunga untuk membuka kartu puisi & percikan hati 3D (klik 2× untuk buka/kuncupkan bunga tersebut).
  - **Titip Pesan Hadiah** — Tulis nama & pesan pribadi, tersimpan di browser dan bisa dibagikan lewat link.
  - **Detak Hangat** — Klik & tahan layar untuk memancarkan gelombang detak *rose-quartz*.
  - **Musik Kotak Musik** (`M`) — Arpeggio *celesta* lembut dengan *stereo reverb* (Web Audio API).

## Cara Menjalankan
Cukup buka `index.html` langsung di browser (Chrome, Edge, atau Firefox), atau jalankan server lokal:
```bash
python -m http.server 5500
```
lalu buka `http://localhost:5500`.

## Kontrol Pintas
- `Drag / Geser`: Putar kamera 360°
- `Scroll`: Zoom dekat / jauh
- `R`: Ulangi animasi mekar dari kuncup
- `Spasi`: Tutup / mekar semua bunga
- `1` / `2` / `3`: Ganti mode Hologram / Kubah 3D / Alami
- `M`: Nyalakan / matikan musik kotak musik

## Struktur File
- `index.html` — Struktur halaman & kontrol UI minimalis
- `style.css` — Tema gelap *glassmorphism*
- `app.js` — Engine WebGL2 3D, shader hologram/kubah kaca, partikel hati, & synthesizer audio
- `flower_data.js` — Layer batang & bunga ter-encode base64 agar bebas CORS offline
- `build_assets.py` — Skrip Python pemrosesan layer gambar sumber
