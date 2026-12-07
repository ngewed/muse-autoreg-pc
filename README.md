# muse-autoreg-pc — Bot Muse untuk PC Windows + Chrome

Bot **semi-otomatis** untuk PC Windows. Satu run = **SATU akun**,
lalu berhenti + lapor. Jangan paralel, jangan loop massal.

Repo GitHub: **`muse-autoreg-pc`**.

## Alur (mode `full`, default)

1. **SWAP** — login Muse dulu di `muse.ai`, lalu buka
   **Settings → General → Meta account** (redirect di Settings ke
   Meta Accounts Center). Di sana: klik baris email paling atas di
   dialog **Your account** → klik **Add or edit contact info** di
   **Default contact info** → klik **Add new contact info** di
   **Contact info** → pilih **Email** → isi email temp dari pool
   `abdil1@` s.d. `abdil100@ngewed1.my.id` (nomor berikutnya tiap run,
   repeat sesudah 100 — lihat “Pool temp-email” di bawah), verifikasi
   OTP dari inbox `https://ngewed1-inbox.ngewed.workers.dev/`, lalu hapus email lama
   (klik baris email lama → **Delete email**). Jangan buka
   `accountscenter.meta.com` langsung — masuknya lewat Settings Muse.
   Settings TIDAK ada tombolnya langsung di halaman utama: bot membukanya
   lewat shortcut **Ctrl+,** dulu, kalau gagal lewat tombol menu (≡) lalu
   klik **Settings** di popup. Kalau Meta Account belum login, bot login
   via email pakai `ngewed1@gmail.com`, OTP-nya dari temp mail, baru
   lanjut ganti email (perintah abdil 7 Des 2026).
2. **LOGOUT** — logout dari Muse sesudah swap selesai.
3. **REDEEM** — **sesudah logout**, redeem invite code di `muse.ai`
   (kode dari env `INVITE_CODE` / argumen `--invite-code`; tidak pernah
   di-hardcode). Perintah abdil 7 Des 2026: "kalo setelah logout redem
   invit code".
4. **REGISTER** — daftar lagi di `muse.ai` pakai
   `ngewed1@gmail.com` yang sudah bebas. OTP pendaftaran dikirim Meta ke
   Gmail dan ter-forward ke inbox yang sama (polling OTP bot membaca
   SEMUA alamat `@ngewed1.my.id`, jadi kode yang mendarat di alamat
   pool mana pun tetap ketemu — tidak peduli nomornya).
5. Kalau lolos sampai layar chat: session cookies disimpan ke
   `accounts-YYYY-MM-DD.json` (format ngewed-sync.json v1) — bisa di-import
   ke aplikasi ngewed clone / MusangAPI.

## Cara menjalankan (di PC Windows)

```cmd
setup-pc.bat           :: sekali saja: cek Node + Chrome, npm install
notepad .env           :: isi INBOX_PASSWORD, META_PASSWORD, INVITE_CODE
node bot.js --dry-run  :: cek inbox + proxy + Chrome (tanpa browser)
node bot.js --mode=full --invite-code KODE   :: semua langkah
```

Mode lain:

```cmd
node bot.js --mode=swap      :: hanya swap email
node bot.js --mode=redeem --invite-code KODE
node bot.js --mode=register  :: hanya daftar ulang
node bot.js --check-inbox    :: cek login + isi inbox saja
node bot.js --headed         :: tampilkan browser (debug)
```

Tutorial lengkap langkah demi langkah ada di **[TUTORIAL.md](TUTORIAL.md)**.

## Kenapa Chrome sistem (bukan Chromium download-an)

- `playwright-core` (bukan `playwright` penuh) + Google Chrome yang sudah
  terinstall di PC abdil.
- **Jangan** download Chromium terpisah dan **jangan** jalankan
  `npx playwright install chromium` — tidak diperlukan di sini.
- Path Chrome dideteksi otomatis (`C:\Program Files\Google\Chrome\Application\chrome.exe`
  dan versi 32-bit), fallback channel `'chrome'`; bisa di-override lewat
  env `CHROME_PATH`.

## Lingkungan (.env)

| Variabel | Wajib | Keterangan |
|---|---|---|
| `INBOX_PASSWORD` | Ya | Password inbox ngewed1-inbox |
| `META_PASSWORD` | Tidak | Password akun Meta/Muse — fallback opsional kalau login Meta minta password, bukan OTP. Login utama Meta via email + OTP dari temp mail |
| `INVITE_CODE` | Ya (redeem/full) | Kode invite — jangan ditebak |
| `PROXY_PASS` | Tidak | Password proxy Ghost; kalau kosong, jalan direct |
| `OLD_EMAIL` | Tidak | Default `ngewed1@gmail.com` |
| `TEMP_EMAIL` | Tidak | Alamat temp paksa (mis. `abdil7@ngewed1.my.id`). **Kosong = pakai pool abdil1..100** |
| `TEMP_EMAIL_PREFIX/DOMAIN/START/END` | Tidak | Pool temp-email, default `abdil` / `ngewed1.my.id` / `1` / `100` |
| `TEMP_EMAIL_INDEX` | Tidak | Paksa nomor pool run ini saja (mis. `42` → `abdil42@...`) |
| `INBOX_URL` | Tidak | Default `https://ngewed1-inbox.ngewed.workers.dev/` |
| `CHROME_PATH` | Tidak | Override path `chrome.exe` |
| `PROXY_HOST/PORT/USER` | Tidak | Default `gate.ghostproxies.net:8080`, user `res-us` |

Semua kredensial **hanya dari env** — tidak ada satu pun yang di-hardcode
di kode, dan tidak ada yang ditulis ke log. OTP & nilai cookie juga tidak
pernah masuk log (hanya status: "OTP diterima", "cookie tersimpan").

## Pool temp-email: abdil1 sampai abdil100, lalu repeat

- Kalau `TEMP_EMAIL` di `.env` **kosong / tidak di-set**, bot pakai pool:
  run pertama `abdil1@ngewed1.my.id`, run berikut `abdil2@`, dan begitu
  seterusnya. Sesudah `abdil100@`, balik lagi ke `abdil1@` (repeat).
- Nomor berikutnya tersimpan di file **`temp-email-index.json`** di folder
  proyek (sudah di-`.gitignore`, tidak ikut ke Git). **Jangan hapus file
  itu** — kalau hilang, pool mulai lagi dari `abdil1@` dan bisa bentrok
  dengan alamat yang sudah terpakai di akun Muse sebelumnya.
- Indeks **hanya maju kalau swap berhasil**. Kalau run berhenti di tengah
  (CAPTCHA, OTP tidak masuk, tombol tidak ketemu), nomor yang sama dipakai
  lagi di run berikut — alamat itu belum terpasang di akun mana pun, jadi
  aman dipakai ulang.
- Paksa nomor tertentu untuk satu run saja (tanpa mengubah file indeks):
  ```cmd
  node bot.js --mode=swap --temp-index 42
  ```
  atau isi `TEMP_EMAIL_INDEX=42` di `.env` untuk run itu.
- Paksa satu alamat tetap (keluar dari pool): isi
  `TEMP_EMAIL=abdil7@ngewed1.my.id` di `.env`, atau
  `node bot.js --mode=swap --temp-email abdil7@ngewed1.my.id`.
- OTP tetap ketemu walau nomornya ganti-ganti: polling OTP bot membaca
  semua email terbaru di inbox tanpa filter alamat, jadi kode Meta yang
  mendarat di `abdil<N>@` mana pun tetap ketemu (log mencatat alamat
  tempat kode itu mendarat).

## Bot berhenti (exit 2) kalau muncul

- CAPTCHA / bot check — **jangan bypass**, selesaikan manual di browser.
- Verifikasi umur (minta kartu kredit/debit, atau tautkan IG/FB) — **jangan
  isi kartu, jangan tautkan IG/FB** tanpa perintah abdil.
- Checkpoint / suspend / waitlist.

Kalau berhenti, lihat screenshot terakhir di `screenshots/` + log di `logs/`,
lalu lanjutkan manual sesuai [TUTORIAL.md](TUTORIAL.md#kalau-bot-berhenti).

## Risiko — baca dulu

- **Domain `ngewed1.my.id` sudah LAKU / terjual (3–4 Des 2026).** Pemilik
  baru bisa mengambil alih routing kapan saja — OTP/recovery yang dikirim
  ke `@ngewed1.my.id` bisa hilang. Kalau OTP swap/register tidak kunjung
  masuk, itu kemungkinan penyebabnya.
- **Selector form belum terverifikasi.** DOM asli Accounts Center dan
  muse.ai belum pernah dilihat dari script ini — bot memakai banyak kandidat
  selector + screenshot tiap langkah. Kalau run pertama berhenti di "tidak
  ditemukan", kirim screenshotnya supaya selector diperbaiki.
- Akun bisa di-flag / dibatasi walau IP bersih. Satu akun per run, jeda
  natural antar langkah.
- File `accounts-YYYY-MM-DD.json` berisi cookie session asli — perlakukan
  seperti password, jangan disebar. File ini di-`.gitignore`.

## File

- `bot.js` — script utama (mode swap/redeem/register/full)
- `lib/inbox.js` — login + polling OTP via API inbox ngewed1-inbox
- `lib/names.js` — nama wanita Indonesia untuk nama tampilan akun baru
- `setup-pc.bat` — setup PC Windows sekali saja
- `TUTORIAL.md` — tutorial Windows lengkap (Bahasa Indonesia)
- `logs/` — log tiap run (tanpa secret)
- `screenshots/` — screenshot tiap langkah (untuk debug selector)
- `accounts-YYYY-MM-DD.json` — dibuat HANYA kalau ada akun yang berhasil
  sampai layar chat
