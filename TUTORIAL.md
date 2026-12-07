# TUTORIAL — Bot Muse Autoreg di PC Windows

Tutorial lengkap menjalankan bot `muse-autoreg-pc` di PC Windows.
Bot ini **semi-otomatis**: satu run = **SATU akun**, lalu berhenti + lapor.
Jangan paralel, jangan loop massal.

## Yang dilakukan bot (ringkas)

1. **Swap** — login Muse dulu di `muse.ai`, lalu buka
   **Settings → General → Meta account** (redirect di Settings ke
   Meta Accounts Center). Di sana: klik baris email paling atas di
   dialog **Your account** → klik **Add or edit contact info** →
   klik **Add new contact info** → pilih **Email** → isi email temp
   dari pool `abdil1@` s.d. `abdil100@ngewed1.my.id` (nomor berikutnya
   tiap run, repeat sesudah 100; OTP dari inbox ngewed1-inbox), lalu hapus
   email lama (klik baris email lama → **Delete email**) supaya Gmail
   itu bebas. Jangan buka `accountscenter.meta.com` langsung.
   Settings TIDAK ada tombolnya langsung di halaman utama: bot membukanya
   lewat shortcut **Ctrl+,** dulu, kalau gagal lewat tombol menu (≡) lalu
   klik **Settings** di popup. Kalau Meta Account belum login, bot login
   via email pakai `ngewed1@gmail.com`, OTP-nya dari temp mail, baru
   lanjut ganti email.
2. **Logout** — logout dari Muse sesudah swap selesai.
3. **Redeem** — **sesudah logout**, redeem invite code di `muse.ai`.
4. **Register** — daftar lagi di `muse.ai` pakai
   `ngewed1@gmail.com` yang sudah bebas (OTP ter-forward ke inbox).
5. Kalau lolos sampai layar chat: session tersimpan ke
   `accounts-YYYY-MM-DD.json` (format ngewed-sync.json v1) untuk di-import
   ke aplikasi ngewed clone / MusangAPI.

---

## 1. Yang perlu disiapkan

- **PC Windows 10 / 11** dengan internet.
- **Google Chrome** terinstall (kalau belum, download di
  https://www.google.com/chrome/ lalu install seperti biasa).
- **Node.js LTS** (lihat langkah 2).
- **Git** (untuk clone repo; kalau belum ada, download di
  https://git-scm.com/download/win).
- Yang harus kamu pegang sendiri (jangan dishare ke siapa pun):
  - Password inbox ngewed1-inbox (yang kamu pasang via dashboard Cloudflare).
  - Password akun Meta/Muse yang emailnya `ngewed1@gmail.com` (opsional,
    fallback kalau login Meta minta password — login utama via email +
    OTP dari temp mail, jadi password tidak selalu dipakai).
  - Kode invite Muse yang mau di-redeem.
  - (Opsional) Password proxy Ghost, kalau mau jalan lewat proxy.

## 2. Install Node.js

1. Buka https://nodejs.org/ di Chrome.
2. Klik tombol **LTS** (versi stabil) lalu download installer `.msi`.
3. Jalankan installer, klik **Next** terus sampai **Finish** (biarkan
   semua centang bawaan, termasuk "Add to PATH").
4. Buka **Command Prompt** baru (tombol Windows → ketik `cmd` → Enter),
   lalu cek:
   ```cmd
   node --version
   ```
   Harus muncul seperti `v22.x.x` (atau lebih baru). Kalau muncul
   `'node' is not recognized`, tutup cmd lalu buka lagi — atau install
   ulang Node.js dan pastikan opsi "Add to PATH" tercentang.

## 3. Clone repo

Di Command Prompt:

```cmd
cd %USERPROFILE%\Documents
git clone https://github.com/ngewed/muse-autoreg-pc.git
cd muse-autoreg-pc
```

> Ganti URL di atas dengan URL repo aslinya kalau nama/owner repo berbeda.
> Kalau belum pakai git, bisa juga download ZIP repo dari GitHub lalu
> extract ke folder, mis. `C:\Users\abdil\Documents\muse-autoreg-pc`.

## 4. Setup sekali saja

Dari dalam folder `muse-autoreg-pc`, double-click **`setup-pc.bat`**
(atau jalankan `setup-pc.bat` di cmd). Script ini akan:

1. Cek `node --version` — kalau belum ada, dia berhenti dan menyuruh
   install Node.js dulu (kembali ke langkah 2).
2. Cek Google Chrome terinstall — kalau belum ada, dia berhenti dan
   menyuruh install Chrome dulu.
3. Jalankan `npm install` (install `playwright-core` saja — **tidak**
   download Chromium terpisah).
4. Buat file `.env` dari `.env.example` (kalau belum ada).
5. Jalankan `node bot.js --dry-run` sebagai tes awal.

Kalau ada langkah yang gagal, baca pesan di layar dan perbaiki sesuai
petunjuknya sebelum lanjut.

## 5. Isi file .env

Buka `.env` dengan Notepad:

```cmd
notepad .env
```

Isi yang **wajib**:

```ini
INBOX_PASSWORD=password-inbox-ngewed1-kamu
META_PASSWORD=password-akun-meta-kamu
INVITE_CODE=kode-invite-kamu
```

`META_PASSWORD` opsional: login Meta Account utama via email +
OTP dari temp mail. Isi `META_PASSWORD` hanya sebagai cadangan kalau
halaman login Meta minta password, bukan OTP.

Yang **opsional** (biarkan kosong kalau tidak dipakai):

```ini
PROXY_PASS=password-proxy-ghost
```

- `PROXY_PASS` kosong = bot jalan **direct** tanpa proxy.
- `OLD_EMAIL` (default `ngewed1@gmail.com`) biasanya tidak perlu diubah.
- **Pool temp-email (abdil1 sampai abdil100, lalu repeat):** biarkan
  `TEMP_EMAIL` kosong di `.env` — bot pakai `abdil1@ngewed1.my.id` di
  run pertama, `abdil2@` di run berikut, dan seterusnya; sesudah
  `abdil100@` balik lagi ke `abdil1@`. Nomor berikutnya tersimpan di
  file `temp-email-index.json` di folder proyek — **jangan hapus file
  itu**, kalau hilang pool mulai lagi dari `abdil1@`. Indeks hanya maju
  kalau swap berhasil; kalau run gagal di tengah, nomor yang sama
  dipakai lagi (alamat itu belum terpasang di akun mana pun).
  Mau paksa nomor tertentu satu run saja:
  ```cmd
  node bot.js --mode=swap --temp-index 42
  ```
  Mau paksa satu alamat tetap: isi `TEMP_EMAIL=abdil7@ngewed1.my.id`.
- `CHROME_PATH` hanya diisi kalau Chrome kamu terinstall di lokasi yang
  tidak biasa, misal:
  ```ini
  CHROME_PATH=D:\Chrome\chrome.exe
  ```

> **PENTING:** file `.env` berisi password — jangan pernah di-commit ke
> Git, jangan dikirim ke siapa pun. File ini sudah ada di `.gitignore`.

## 6. Tes dulu tanpa browser (dry-run)

```cmd
node bot.js --dry-run
```

Yang dicek: login inbox ngewed1-inbox + koneksi proxy (kalau dipakai) +
Chrome ketemu di PC. Kalau keluar `Dry-run SELESAI.` berarti siap jalan.
Kalau gagal, baca pesannya:

- `INBOX_PASSWORD belum di-set` → isi `.env` dulu (langkah 5).
- `Login inbox gagal (HTTP 401)` → password inbox salah; cek lagi
  password yang dipasang di dashboard Cloudflare.
- `Chrome tidak ketemu` → install Chrome, atau isi `CHROME_PATH` di `.env`.

Cek isi inbox saja (tanpa browser juga):

```cmd
node bot.js --check-inbox
```

## 7. Menjalankan bot

### Sekali jalan semua langkah (paling umum)

```cmd
node bot.js --mode=full --invite-code KODE-INVITE-KAMU
```

Kalau `INVITE_CODE` sudah diisi di `.env`, cukup:

```cmd
node bot.js --mode=full
```

### Per langkah (kalau mau jalan bertahap)

```cmd
node bot.js --mode=swap
node bot.js --mode=redeem --invite-code KODE-INVITE-KAMU
node bot.js --mode=register
```

### Opsi lain

```cmd
node bot.js --headed
```
Menampilkan jendela Chrome selama bot jalan (buat debug — kamu bisa
melihat langsung apa yang terjadi di layar).

```cmd
node bot.js --mode=swap --email ngewed1@gmail.com --temp-email abdil@ngewed1.my.id
```
Override email lama / email temp tanpa mengubah `.env`.

## 8. Selama bot jalan

- Jangan klik-klik di jendela Chrome yang dibuka bot (mode `--headed`),
  dan jangan tutup jendelanya — biarkan sampai bot selesai / berhenti
  sendiri.
- Bot memberi jeda natural antar langkah (2–5 detik). Total satu run
  biasanya beberapa menit, tergantung seberapa cepat OTP masuk.
- Log tiap run tersimpan di `logs/run-YYYYMMDDHHMMSS.log` dan screenshot
  tiap langkah di `screenshots/`.
- Kalau sukses sampai layar chat, file `accounts-YYYY-MM-DD.json` dibuat
  di folder proyek — file ini berisi cookie session, **perlakukan seperti
  password, jangan disebar**.

## 9. Kalau bot berhenti

Bot **sengaja berhenti** (exit code 2 + screenshot + log) di titik-titik
ini — ini bukan error, ini pengaman:

### a. CAPTCHA / bot check ("Verify you're human", "I'm not a robot")

- **Jangan bypass.** Selesaikan CAPTCHA-nya **manual** di Chrome yang
  terbuka (mode `--headed`), lalu jalankan lagi mode yang tertunda,
  mis. `node bot.js --mode=register`.
- Kalau bot jalan headless (tanpa jendela), ulangi dengan `--headed`
  supaya kamu bisa menyelesaikan CAPTCHA-nya sendiri.

### b. Verifikasi umur (minta kartu kredit/debit, atau tautkan IG/FB)

- **Jangan isi kartu, jangan tautkan IG/FB** tanpa perintah abdil.
- Bot berhenti di sini dengan sengaja. Keputusan cara verifikasi umur
  ada di tangan abdil — bukan bot.

### c. Checkpoint / akun di-suspend / diminta verifikasi identitas

- **Tinggalkan akun itu.** Jangan isi verifikasi nomor HP / SMS / WA.
- Akun yang kena checkpoint/suspend tidak dipakai lagi di run
  berikutnya — buat akun baru dari awal (mode `full` dengan akun baru).

### d. Waitlist ("Join the waitlist" / region belum didukung)

- Berarti region/IP saat ini belum didukung Muse. Coba lagi dengan
  proxy negara yang didukung (isi `PROXY_PASS` di `.env`), atau tunggu.

### e. "Input tidak ditemukan" / "tombol tidak ditemukan"

- Tampilan Accounts Center / muse.ai berubah dari yang bot kenali.
- Buka screenshot terakhir di folder `screenshots/`, lihat tampilan
  sebenarnya, dan kirim screenshot + log (`logs/`) ke abdil supaya
  selector bot diperbaiki. Jangan tebak-tebak klik sendiri di tengah run.

### f. OTP tidak masuk (3 menit)

- Cek manual di https://ngewed1-inbox.ngewed.workers.dev/ — login lalu
  ketik alamat pool yang dipakai run itu (mis. `abdil1@ngewed1.my.id`)
  untuk lihat email terbaru. Polling OTP bot sendiri membaca semua
  alamat `@ngewed1.my.id`, jadi kode yang mendarat di nomor pool mana
  pun tetap ketemu.
- Cek juga Gmail `ngewed1@gmail.com`: filter forward ke
  `abdil@ngewed1.my.id` harus aktif (pengirim `security@account.meta.com`
  dan `notification@email.meta.com`).
- **Ingat: domain `ngewed1.my.id` sudah LAKU / terjual (3–4 Des 2026).**
  Pemilik baru bisa mengambil alih routing kapan saja — kalau OTP
  mendadak tidak pernah masuk lagi, kemungkinan besar ini penyebabnya.

## 10. Troubleshooting

| Gejala | Penyebab / solusi |
|---|---|
| `'node' is not recognized` | Node.js belum terinstall / cmd dibuka sebelum install. Install Node.js LTS (langkah 2), tutup cmd, buka lagi. |
| `modul playwright-core belum terinstall` | Jalankan `setup-pc.bat` lagi, atau `npm install` di folder proyek. |
| `Chrome tidak ketemu` | Install Google Chrome, atau isi `CHROME_PATH` di `.env` dengan path `chrome.exe`. |
| `INBOX_PASSWORD belum di-set` | Isi `.env` (langkah 5). |
| `Login inbox gagal (HTTP 401)` | Password inbox salah / belum dipasang di Worker. Cek di dashboard Cloudflare. |
| `Proxy: TCP GAGAL tersambung` | Internet / host proxy / password proxy bermasalah. Cek `PROXY_HOST/PORT/USER/PASS` di `.env`, atau kosongkan `PROXY_PASS` untuk jalan direct. |
| Bot berhenti di "input email tidak ditemukan" | Selector belum cocok dengan DOM asli — lihat screenshot terakhir, kirim ke abdil. |
| `accounts-YYYY-MM-DD.json` tidak dibuat | Normal kalau run berhenti di tengah (CAPTCHA/verifikasi umur/dll). File ini HANYA dibuat kalau akun berhasil sampai layar chat. |
| Chrome terbuka tapi halaman kosong / error | Tutup semua jendela Chrome dulu, lalu jalankan bot lagi. Chrome yang sudah berjalan dengan profil lain bisa bentrok dengan bot. |

## 11. Aturan yang selalu berlaku

- Satu run = **SATU akun**. Mau akun berikut? Jalankan lagi dari awal.
- Jangan paralel / jangan loop massal.
- Jangan isi kartu kredit/debit, jangan tautkan IG/FB, jangan bypass
  CAPTCHA, jangan verifikasi nomor HP orang lain.
- Password, OTP, dan nilai cookie **tidak pernah** ditulis ke log atau
  file — kalau kamu menemukan secret di log, laporkan segera.
- File `.env` dan `accounts-*.json` jangan pernah di-commit / disebar.
