// lib/inbox.js — baca OTP dari inbox ngewed1-inbox via API Worker-nya.
//
// API (dari ~/workspace/ngewed1-inbox/src/worker.js):
//   POST {INBOX_URL}/api/login  body JSON {password} -> Set-Cookie session
//   GET  {INBOX_URL}/api/emails?to=<alamat>&limit=5
//        -> { emails: [{ id, from, to, subject, date, snippet,
//                        text_body, html_body, ... }] }
//        (tanpa fields=summary, kolom default "*" jadi text_body ikut ada;
//         urutan: created_at DESC, id DESC = email terbaru dulu)
// Password HANYA dari env INBOX_PASSWORD. Nilai password & OTP TIDAK
// PERNAH di-log atau ditulis ke file.
const INBOX_URL = (process.env.INBOX_URL || "https://ngewed1-inbox.ngewed.workers.dev/").replace(/\/+$/, "");
const OTP_TIMEOUT_MS = 3 * 60 * 1000;
const OTP_POLL_MS = 15 * 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Ambil kode 6 digit dari satu baris email (subject/snippet/text_body).
// Kembalikan string kode ATAU null. Nilai kode TIDAK PERNAH di-log.
function extractOtpCode(row) {
  if (!row) return null;
  const hay = `${row.subject || ""}\n${row.snippet || ""}\n${row.text_body || ""}`;
  const m = hay.match(/\b(\d{6})\b/);
  return m ? m[1] : null;
}

class InboxClient {
  constructor({ baseUrl = INBOX_URL, password } = {}) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.password = password;
    this.cookie = null; // nilai cookie session — jangan pernah di-log
  }

  // Login ke inbox. Lempar Error kalau password belum di-set / salah.
  async login() {
    if (!this.password) {
      throw new Error("INBOX_PASSWORD belum di-set. Isi di file .env (lihat .env.example).");
    }
    const res = await fetch(`${this.baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: this.password }),
    });
    if (!res.ok) {
      let detail = "";
      try {
        const j = await res.json();
        detail = j.error ? ` — ${j.error}` : "";
      } catch { /* abaikan */ }
      throw new Error(`Login inbox gagal (HTTP ${res.status})${detail}. Cek INBOX_PASSWORD.`);
    }
    const setCookie = res.headers.get("set-cookie");
    if (!setCookie) throw new Error("Login inbox gagal: server tidak mengembalikan session cookie.");
    this.cookie = setCookie.split(";")[0];
    return true;
  }

  // Ambil email terbaru untuk satu alamat (default 5 baris).
  async latestEmails(to, limit = 5) {
    if (!this.cookie) await this.login();
    const url = `${this.baseUrl}/api/emails?to=${encodeURIComponent(to)}&limit=${limit}`;
    const res = await fetch(url, { headers: { Cookie: this.cookie } });
    if (res.status === 401) {
      // Session habis: login ulang sekali, lalu coba lagi.
      this.cookie = null;
      await this.login();
      const retry = await fetch(url, { headers: { Cookie: this.cookie } });
      if (!retry.ok) throw new Error(`Gagal baca inbox (HTTP ${retry.status}).`);
      const data = await retry.json();
      return data.emails || [];
    }
    if (!res.ok) throw new Error(`Gagal baca inbox (HTTP ${res.status}).`);
    const data = await res.json();
    return data.emails || [];
  }

  // Ambil email terbaru TANPA filter alamat (semua alamat @domain).
  // Dipakai pollOtp: kode Meta bisa mendarat di alamat lain dari `to`.
  // (Temuan 7 Des 2026: kode login masuk ke abdil1@ngewed1.my.id, bot
  //  mem-poll abdil@ngewed1.my.id — filter `to` di API bersifat substring,
  //  "abdil@" BUKAN substring "abdil1@", jadi kode tidak pernah ketemu
  //  meski sudah tampil di daftar inbox.)
  async latestEmailsAny(limit = 10) {
    if (!this.cookie) await this.login();
    const url = `${this.baseUrl}/api/emails?limit=${limit}`;
    const res = await fetch(url, { headers: { Cookie: this.cookie } });
    if (res.status === 401) {
      // Session habis: login ulang sekali, lalu coba lagi.
      this.cookie = null;
      await this.login();
      const retry = await fetch(url, { headers: { Cookie: this.cookie } });
      if (!retry.ok) throw new Error(`Gagal baca inbox (HTTP ${retry.status}).`);
      const data = await retry.json();
      return data.emails || [];
    }
    if (!res.ok) throw new Error(`Gagal baca inbox (HTTP ${res.status}).`);
    const data = await res.json();
    return data.emails || [];
  }

  // Polling OTP 6 digit dari Meta sampai maks 3 menit (cek tiap 15 detik).
  // Sengaja TIDAK filter per alamat `to`: kode bisa mendarat di alamat
  // mana pun di domain (mis. forward Gmail ke abdil1@, padahal TEMP_EMAIL
  // abdil@). Penanda email kode yang dicari:
  //   - pengirim/subjek mengandung "meta" (Meta, security@account.meta.com,
  //     notification@email.meta.com) ATAU subjek mengandung "log in";
  //   - ada kode 6 digit di subject/snippet/text_body.
  // Baris yang sudah ada SEBELUM polling dimulai diabaikan, KECUALI yang
  // umurnya < 5 menit — kode yang baru diminta bot bisa mendarat sepersekian
  // detik sebelum fetch pertama (kasus 7 Des 2026: email 10:29, polling
  // mulai 10:29:35). Umur dihitung dari header `date` email.
  // onWait(msg) dipanggil tiap poll kosong (untuk log status, tanpa nilai OTP).
  // Kembalikan kode (string) ATAU null kalau tidak masuk-masuk.
  // Alamat tujuan email yang ketemu disimpan di `this.lastCodeTo` (bukan
  // secret — alamat inbox sendiri) supaya log bisa menunjukkan ke mana
  // kode itu mendarat.
  async pollOtp(to, onWait) {
    const startedAt = Date.now();
    const FRESH_MS = 5 * 60 * 1000;
    const deadline = startedAt + OTP_TIMEOUT_MS;
    const seenIds = new Set();
    const isFresh = (row) => {
      const ms = Date.parse(row.date || "");
      return Number.isFinite(ms) && ms <= startedAt + 60 * 1000 && startedAt - ms <= FRESH_MS;
    };
    const isMetaCodeMail = (row) => {
      const hay = `${row.from || ""} ${row.subject || ""}`.toLowerCase();
      return hay.includes("meta") || (row.subject || "").toLowerCase().includes("log in");
    };
    try {
      for (const row of await this.latestEmailsAny(10)) {
        if (!isFresh(row)) seenIds.add(row.id);
      }
    } catch { /* kalau gagal baca awal, polling tetap jalan */ }
    while (Date.now() < deadline) {
      const rows = await this.latestEmailsAny(10);
      for (const row of rows) {
        if (seenIds.has(row.id)) continue;
        seenIds.add(row.id);
        if (!isMetaCodeMail(row)) continue;
        const code = extractOtpCode(row);
        if (code) {
          this.lastCodeTo = row.to || null;
          return code;
        }
      }
      if (onWait) onWait();
      await sleep(OTP_POLL_MS);
    }
    return null;
  }
}

module.exports = { InboxClient, extractOtpCode, OTP_TIMEOUT_MS, OTP_POLL_MS, INBOX_URL };
