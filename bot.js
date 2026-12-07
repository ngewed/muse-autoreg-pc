#!/usr/bin/env node
/**
 * muse-autoreg-pc — bot SEMI-OTOMATIS untuk Muse, khusus PC WINDOWS + Chrome.
 *
 * Satu run = SATU akun, lalu berhenti + lapor. Jangan paralel, jangan loop massal.
 *
 * Alur (mode full, default):
 *   1. SWAP    — LOGIN MUSE DULU di muse.ai (akun ngewed1@gmail.com),
 *                  lalu buka Settings -> General -> Meta account
 *                  (redirect di Settings ke Meta Accounts Center),
 *                  di sana: klik baris email paling atas di dialog
 *                  "Your account" -> klik "Add or edit contact info"
 *                  di "Default contact info" -> klik "Add new contact
 *                  info" di "Contact info" -> pilih "Email" -> isi
 *                  email temp dari pool abdil1..abdil100@ngewed1.my.id
 *                  (nomor berikutnya, repeat sesudah 100), verifikasi OTP dari
 *                  inbox ngewed1-inbox, lalu hapus email lama dengan
 *                  klik baris email lama -> "Delete email" (email lama
 *                  = yang tampil di layar, dicatat di log).
 *                  JANGAN buka accountscenter.meta.com langsung —
 *                  masuknya lewat Settings Muse.
 *                  Kalau Meta Account belum login, login via email
 *                  pakai ngewed1@gmail.com, OTP ada di temp mail
 *                  (perintah abdil 7 Des 2026) — lihat langkah 1d.
 *   2. LOGOUT  — logout dari Muse sesudah swap selesai.
 *   3. REDEEM  — SESUDAH LOGOUT, redeem invite code di muse.ai
 *                  (kode dari env INVITE_CODE atau argumen
 *                  --invite-code; TIDAK PERNAH di-hardcode).
 *                  Perintah abdil 7 Des 2026: "kalo setelah logout
 *                  redem invit code".
 *   4. REGISTER — daftar lagi di muse.ai pakai ngewed1@gmail.com
 *                  yang sudah bebas; OTP/notif pendaftaran ter-forward ke
 *                  abdil@ngewed1.my.id, jadi dibaca dari inbox yang sama.
 *   5. Kalau lolos sampai layar chat: session cookies disimpan ke
 *      accounts-YYYY-MM-DD.json (format ngewed-sync.json v1) untuk di-import
 *      ke aplikasi ngewed clone / MusangAPI.
 *
 * BERHENTI (exit 2, screenshot + log) di: CAPTCHA/bot check, verifikasi umur
 * (kartu/IG/FB), checkpoint/suspend, waitlist. Jangan isi kartu, jangan
 * tautkan IG/FB, jangan bypass apa pun — titik itu butuh tangan abdil.
 *
 * KREDENSIAL: semuanya HANYA dari environment (.env atau export):
 *   INBOX_PASSWORD — password inbox ngewed1-inbox (jangan hardcode/log)
 *   META_PASSWORD  — password akun Meta/Muse, OPSIONAL fallback
 *                  (login utama Meta Account via email + OTP dari temp
 *                  mail; password hanya dipakai kalau halaman login
 *                  Meta minta password, bukan OTP — jangan hardcode/log)
 *   INVITE_CODE    — kode invite untuk redeem (jangan hardcode)
 *   PROXY_PASS     — password proxy Ghost, OPSIONAL (tanpa ini jalan direct)
 * OTP & nilai cookie juga TIDAK PERNAH masuk log (hanya status).
 *
 * PC Windows: bot ini pakai `playwright-core` + Chrome sistem yang sudah
 * terinstall di PC abdil (executablePath dari env CHROME_PATH, atau lokasi
 * umum Chrome di Windows, fallback channel 'chrome'). JANGAN download
 * Chromium terpisah dan JANGAN jalankan `npx playwright install chromium`.
 *
 * Pakai (di Command Prompt / PowerShell, dari folder proyek):
 *   node bot.js --mode=swap --temp-index 42  # pakai abdil42@... run ini
 *   node bot.js --check-inbox                 # cek login + isi inbox saja
 *   node bot.js --dry-run                     # cek inbox + proxy + Chrome
 *   node bot.js --mode=swap                   # hanya langkah swap email
 *   node bot.js --mode=redeem --invite-code KODE
 *   node bot.js --mode=register               # hanya daftar ulang
 *   node bot.js --mode=full --invite-code KODE   # semua langkah (default)
 *   node bot.js --headed                      # tampilkan browser (debug)
 */
const fs = require("node:fs");
const path = require("node:path");
const { execSync } = require("node:child_process");
const net = require("node:net");
// playwright-core di-require malas di launchBrowser() supaya mode tanpa
// browser (--check-inbox / --dry-run) tetap jalan walau npm install belum
// dilakukan.
const { InboxClient } = require("./lib/inbox");
const { randomName } = require("./lib/names");

// ---------- muat .env (kalau ada) — tanpa menimpa env yang sudah di-set ----------
(function loadDotEnv() {
  const envFile = path.join(__dirname, ".env");
  if (!fs.existsSync(envFile)) return;
  for (const line of fs.readFileSync(envFile, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    process.env[m[1]] = v;
  }
})();

// ---------- konfigurasi ----------
const OLD_EMAIL = process.env.OLD_EMAIL || "ngewed1@gmail.com"; // akun Muse saat ini
// Pool alamat temp abdil1..abdil100 (perintah abdil 7 Des 2026:
// "abdil1 sampai abdil 100, kan nanti repeat").
// Kalau TEMP_EMAIL di-set eksplisit ke alamat bernomor (mis. abdil7@...)
// atau alamat lain, itu yang dipakai. Kalau TEMP_EMAIL tidak di-set, atau
// masih nilai lama abdil@ngewed1.my.id (tanpa nomor), bot pakai pool:
// ambil nomor berikutnya dari temp-email-index.json, pakai abdil<N>@...,
// lalu majukan indeks HANYA kalau swap berhasil. Sesudah 100, balik ke 1.
const TEMP_EMAIL_EXPLICIT = process.env.TEMP_EMAIL || null;
const TEMP_EMAIL_PREFIX = process.env.TEMP_EMAIL_PREFIX || "abdil";
const TEMP_EMAIL_DOMAIN = process.env.TEMP_EMAIL_DOMAIN || "ngewed1.my.id";
const TEMP_EMAIL_START = Number.parseInt(process.env.TEMP_EMAIL_START || "1", 10) || 1;
const TEMP_EMAIL_END = Number.parseInt(process.env.TEMP_EMAIL_END || "100", 10) || 100;
const TEMP_INDEX_FILE = path.join(__dirname, "temp-email-index.json");

function readTempIndex() {
  // TEMP_EMAIL_INDEX (env) menang untuk run ini saja.
  const fromEnv = Number.parseInt(process.env.TEMP_EMAIL_INDEX || "", 10);
  if (Number.isFinite(fromEnv) && fromEnv >= TEMP_EMAIL_START && fromEnv <= TEMP_EMAIL_END) return fromEnv;
  try {
    const saved = JSON.parse(fs.readFileSync(TEMP_INDEX_FILE, "utf8"));
    const n = Number.parseInt(saved.next, 10);
    if (Number.isFinite(n) && n >= TEMP_EMAIL_START && n <= TEMP_EMAIL_END) return n;
  } catch { /* file belum ada / rusak — mulai dari awal */ }
  return TEMP_EMAIL_START;
}

function resolveTempEmail() {
  // Alamat eksplisit bernomor / alamat lain: hormati apa adanya.
  if (TEMP_EMAIL_EXPLICIT && TEMP_EMAIL_EXPLICIT !== `${TEMP_EMAIL_PREFIX}@${TEMP_EMAIL_DOMAIN}`) {
    const m = TEMP_EMAIL_EXPLICIT.match(new RegExp(`^${TEMP_EMAIL_PREFIX}(\\d+)@`));
    return { email: TEMP_EMAIL_EXPLICIT, index: m ? Number.parseInt(m[1], 10) : null, isPool: false };
  }
  const n = readTempIndex();
  return { email: `${TEMP_EMAIL_PREFIX}${n}@${TEMP_EMAIL_DOMAIN}`, index: n, isPool: true };
}

function advanceTempEmailIndex(usedIndex) {
  if (!usedIndex || usedIndex < TEMP_EMAIL_START || usedIndex > TEMP_EMAIL_END) return null;
  const next = usedIndex >= TEMP_EMAIL_END ? TEMP_EMAIL_START : usedIndex + 1;
  try {
    fs.writeFileSync(TEMP_INDEX_FILE, JSON.stringify({
      next,
      lastUsed: `${TEMP_EMAIL_PREFIX}${usedIndex}@${TEMP_EMAIL_DOMAIN}`,
      updatedAt: new Date().toISOString(),
    }, null, 2), "utf8");
  } catch (e) {
    log(`PERINGATAN: gagal menyimpan indeks temp-email (${e.message}) — run berikut bisa mengulang alamat yang sama.`);
    return null;
  }
  return next;
}

let TEMP_EMAIL = resolveTempEmail().email; // email temp pengganti (pool / eksplisit) — di-resolve ulang di main() sesudah parseArgs (supaya --temp-index kebaca)
const INBOX_URL = (process.env.INBOX_URL || "https://ngewed1-inbox.ngewed.workers.dev/").replace(/\/+$/, "");
const ACCOUNTS_CENTER_URL = "https://accountscenter.meta.com/";
const MUSE_URL = process.env.MUSE_URL || "https://muse.ai/";
const DOB = { day: "1", month: "January", year: "2000" };

const runId = new Date().toISOString().replace(/[-:T.]/g, "").slice(0, 14);
const logDir = path.join(__dirname, "logs");
const shotDir = path.join(__dirname, "screenshots");
fs.mkdirSync(logDir, { recursive: true });
fs.mkdirSync(shotDir, { recursive: true });
const logFile = path.join(logDir, `run-${runId}.log`);

const ts = () => new Date().toISOString().replace("T", " ").slice(0, 19);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const randDelay = (min = 2000, max = 5000) => sleep(min + Math.random() * (max - min));

function log(msg) {
  const line = `[${ts()}] ${msg}`;
  console.log(line);
  fs.appendFileSync(logFile, line + "\n", "utf8");
}

function parseArgs() {
  const args = {
    mode: "full", inviteCode: null, headed: false,
    dryRun: false, checkInbox: false,
    email: null, tempEmail: null,
  };
  for (let i = 2; i < process.argv.length; i++) {
    const a = process.argv[i];
    if (a === "--check-inbox") args.checkInbox = true;
    else if (a === "--dry-run") args.dryRun = true;
    else if (a === "--headed") args.headed = true;
    else if (a === "--mode") args.mode = process.argv[++i];
    else if (a.startsWith("--mode=")) args.mode = a.slice("--mode=".length);
    else if (a === "--invite-code") args.inviteCode = process.argv[++i];
    else if (a.startsWith("--invite-code=")) args.inviteCode = a.slice("--invite-code=".length);
    else if (a === "--email") args.email = process.argv[++i];
    else if (a.startsWith("--email=")) args.email = a.slice("--email=".length);
    else if (a === "--temp-email") args.tempEmail = process.argv[++i];
    else if (a.startsWith("--temp-email=")) args.tempEmail = a.slice("--temp-email=".length);
    else if (a === "--temp-index") process.env.TEMP_EMAIL_INDEX = process.argv[++i];
    else if (a.startsWith("--temp-index=")) process.env.TEMP_EMAIL_INDEX = a.slice("--temp-index=".length);
  }
  return args;
}

// ---------- Chrome sistem Windows ----------
// Urutan: env CHROME_PATH -> lokasi umum Chrome 64-bit -> 32-bit ->
// fallback: channel 'chrome' (Playwright cari sendiri Chrome terinstall).
// Kembalikan path string ATAU null (kalau null, pakai channel 'chrome').
function resolveChrome() {
  const candidates = [];
  if (process.env.CHROME_PATH) candidates.push(process.env.CHROME_PATH);
  const pf = process.env.ProgramFiles || "C:\\Program Files";
  const pf86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
  candidates.push(
    `${pf}\\Google\\Chrome\\Application\\chrome.exe`,
    `${pf86}\\Google\\Chrome\\Application\\chrome.exe`,
  );
  // Di mesin non-Windows (mis. saat cek sintaks di VM), lokasi di atas
  // tidak ada — kembalikan null supaya fallback channel yang dipakai.
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch { /* lanjut */ }
  }
  return null;
}

// ---------- deteksi gate halaman ----------
async function pageTextLower(page) {
  try {
    const t = await page.evaluate(() => document.body.innerText || "");
    return t.toLowerCase();
  } catch {
    return "";
  }
}

function detectGate(text) {
  if (/suspended|account (has been )?disabled|your account (was|has been) (suspended|disabled)|checkpoint|confirm (your )?identity|verify (your )?identity|unusual activity/.test(text))
    return "CHECKPOINT";
  if (/waitlist|not yet available|not available in your (country|region)|join the waitlist/.test(text))
    return "WAITLIST";
  if (/captcha|verify (you are|you're) human|i'm not a robot|are you a robot|human verification|bot check/.test(text))
    return "CAPTCHA";
  if (/verify your age|age verification|confirm your age|prove (you are|you're) 18|verify with a (credit|debit) card|link (your )?instagram|link (your )?facebook/.test(text))
    return "AGE_VERIFICATION";
  return null;
}

async function shot(page, name) {
  const file = path.join(shotDir, `${runId}-${name}.png`);
  try {
    await page.screenshot({ path: file, fullPage: false });
    log(`Screenshot tersimpan: screenshots/${runId}-${name}.png`);
  } catch (e) {
    log(`Gagal screenshot ${name}: ${e.message}`);
  }
}

// Cari locator pertama yang cocok dari daftar kandidat (timeout pendek).
async function firstLocator(page, candidates, timeoutMs = 8000) {
  for (const sel of candidates) {
    const loc = page.locator(sel).first();
    try {
      await loc.waitFor({ state: "visible", timeout: timeoutMs });
      return loc;
    } catch { /* coba kandidat berikutnya */ }
  }
  return null;
}

async function clickButtonByText(page, patterns) {
  for (const re of patterns) {
    const btn = page.getByRole("button", { name: re }).first();
    try {
      await btn.waitFor({ state: "visible", timeout: 5000 });
      await btn.click();
      return true;
    } catch { /* lanjut */ }
  }
  return false;
}

async function clickLinkByText(page, patterns) {
  for (const re of patterns) {
    const link = page.getByRole("link", { name: re }).first();
    try {
      await link.waitFor({ state: "visible", timeout: 5000 });
      await link.click();
      return true;
    } catch { /* lanjut */ }
  }
  return false;
}

// Klik elemen teks apa pun yang memuat `text` — dipakai untuk baris/row di
// dialog Meta (mis. baris email di "Your account" / "Contact info"), yang
// bukan button/link biasa.
async function clickVisibleText(page, text, timeoutMs = 8000) {
  const loc = page.locator(`text=${text}`).first();
  try {
    await loc.waitFor({ state: "visible", timeout: timeoutMs });
    await loc.click();
    return true;
  } catch {
    return false;
  }
}

// Daftar alamat email yang terlihat di halaman saat ini (unik, urut tampil).
async function detectEmailsOnPage(page) {
  try {
    return await page.evaluate(() => {
      const txt = document.body.innerText || "";
      const m = txt.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g);
      return m ? [...new Set(m)] : [];
    });
  } catch {
    return [];
  }
}

// Cek gate di halaman saat ini; kalau ketemu, log + screenshot + kembalikan
// nama gate (pemanggil harus return 2). Kalau tidak ada gate, null.
async function checkGate(page, shotName) {
  const gate = detectGate(await pageTextLower(page));
  if (gate) {
    await shot(page, shotName);
    log(`STOP: ${gate}. Jangan bypass / jangan isi apa pun. Lihat screenshot ${shotName}.`);
  }
  return gate;
}

// ---------- simpan cookies (format ngewed-sync.json v1) ----------
async function saveSession(context, email) {
  const cookies = await context.cookies();
  const mapped = cookies.map((c) => ({
    domain: c.domain,
    name: c.name,
    value: c.value,
    path: c.path,
    secure: !!c.secure,
    httpOnly: !!c.httpOnly,
  }));
  const date = new Date().toISOString().slice(0, 10);
  const file = path.join(__dirname, `accounts-${date}.json`);
  let doc = { app: "ngewed clone", syncVersion: 1, exportedAt: new Date().toISOString(), exportedFrom: "muse-autoreg-pc", accounts: [] };
  if (fs.existsSync(file)) {
    try { doc = JSON.parse(fs.readFileSync(file, "utf8")); } catch { /* timpa dengan dokumen baru */ }
  }
  doc.accounts = doc.accounts.filter((a) => a.account !== email);
  doc.accounts.push({ service: "Muse AI", account: email, cookies: mapped });
  fs.writeFileSync(file, JSON.stringify(doc, null, 2), "utf8");
  const hasSess = mapped.some((c) => c.name === "hatch_sess");
  log(`Cookie tersimpan: ${mapped.length} cookie, hatch_sess: ${hasSess ? "YA" : "TIDAK"} -> accounts-${date}.json`);
  return file;
}

// ---------- browser ----------
function proxyConfig() {
  if (!process.env.PROXY_PASS) return null; // tanpa PROXY_PASS: jalan direct
  return {
    server: `http://${process.env.PROXY_HOST || "gate.ghostproxies.net"}:${process.env.PROXY_PORT || "8080"}`,
    username: process.env.PROXY_USER || "res-us",
    password: process.env.PROXY_PASS,
  };
}

async function launchBrowser(args) {
  let chromium;
  try {
    ({ chromium } = require("playwright-core"));
  } catch {
    log("ERROR: modul playwright-core belum terinstall. Jalankan setup-pc.bat (atau: npm install) di folder proyek ini dulu.");
    return null;
  }
  const exe = resolveChrome();
  if (exe) log(`Chrome: ${exe}`);
  else log("Chrome: pakai channel 'chrome' (cari Chrome terinstall di PC).");
  const proxy = proxyConfig();
  if (proxy) log(`Proxy: ${proxy.server} (user ${proxy.username})`);
  else log("Proxy: tidak dipakai (PROXY_PASS kosong — jalan direct).");
  const launchOpts = {
    headless: !args.headed,
    proxy: proxy || undefined,
    args: ["--no-sandbox"],
  };
  if (exe) launchOpts.executablePath = exe;
  else launchOpts.channel = "chrome";
  const browser = await chromium.launch(launchOpts);
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    locale: "en-US",
  });
  return { browser, context, page: await context.newPage() };
}

// ---------- langkah 1: SWAP email via Muse -> Settings -> Meta account ----------
// Urutan (perintah abdil 7 Des 2026 — JANGAN buka Accounts Center langsung):
//   login Muse dulu di muse.ai -> buka Settings -> General -> Meta account
//   (redirect di Settings ke Meta Accounts Center) -> tambah TEMP_EMAIL
//   -> OTP dari inbox -> lalu hapus OLD_EMAIL.
// Selector BEST-EFFORT: DOM muse.ai / Settings / Accounts Center belum
// pernah diverifikasi dari script ini — kalau langkah gagal, screenshot
// di screenshots/ menunjukkan tampilan sebenarnya.
// Login Muse: kalau sudah di layar chat, langsung lanjut. Kalau minta
// email, isi OLD_EMAIL lalu lanjut — kalau muncul input OTP, kodenya
// dipoll dari inbox temp (OTP Meta di-forward Gmail -> temp); kalau
// muncul input password, isi META_PASSWORD dari env.
async function loginMuseIfNeeded(page, inbox, oldEmail, tempEmail) {
  const composer = page.locator('textarea, [contenteditable="true"]').first();
  try {
    await composer.waitFor({ state: "visible", timeout: 8000 });
    log("Sudah login di Muse (layar chat terlihat).");
    return 0;
  } catch { /* belum login — lanjut ke form login */ }
  const emailInput = await firstLocator(page, [
    'input[type="email"]',
    'input[name*="email" i]',
    'input[autocomplete="email"]',
    'input[autocomplete="username"]',
    'input[placeholder*="email" i]',
    'input[inputmode="email"]',
  ], 15000);
  if (!emailInput) {
    log("Form login Muse tidak ditemukan — mungkin sudah login tapi bukan layar chat, atau halaman berubah. Lihat screenshot 05-muse-home.");
    return 2;
  }
  log(`Login Muse: isi email ${oldEmail}...`);
  await emailInput.fill(oldEmail);
  await randDelay(1500, 3000);
  await clickButtonByText(page, [/continue/i, /log ?in/i, /sign ?in/i, /next/i]).catch(() => {});
  try { await emailInput.press("Enter"); } catch { /* abaikan */ }
  await randDelay();
  await shot(page, "06-after-muse-email");
  if (await checkGate(page, "06-after-muse-email")) return 2;
  // Sudah di chat? Berarti login selesai tanpa OTP/password.
  try {
    await composer.waitFor({ state: "visible", timeout: 8000 });
    log("Login Muse selesai (layar chat terlihat).");
    return 0;
  } catch { /* lanjut: cek OTP atau password */ }
  // Cabang OTP: kode 6 digit dari Meta, di-forward Gmail -> inbox temp.
  const otpInput = await firstLocator(page, [
    'input[autocomplete="one-time-code"]',
    'input[inputmode="numeric"]',
    'input[name*="code" i]',
    'input[name*="otp" i]',
    'input[maxlength="6"]',
  ], 10000);
  if (otpInput) {
    log(`Login Muse minta OTP. Polling inbox ${tempEmail} (maks 3 menit)...`);
    const code = await inbox.pollOtp(tempEmail, () => log("OTP login belum masuk, tunggu 15 detik..."));
    if (!code) { log(`STOP: OTP login Muse tidak masuk ke inbox dalam 3 menit (dicek semua alamat @ngewed1.my.id, bukan cuma ${tempEmail}).`); return 2; }
    log(`OTP login diterima (6 digit)${inbox.lastCodeTo ? ` — masuk ke ${inbox.lastCodeTo}` : ""}.`);
    await otpInput.fill(code);
    await randDelay(1500, 3000);
    await clickButtonByText(page, [/verify/i, /continue/i, /submit/i, /log ?in/i, /next/i]).catch(() => {});
    try { await otpInput.press("Enter"); } catch { /* abaikan */ }
    await randDelay();
    await shot(page, "07-after-muse-otp");
    if (await checkGate(page, "07-after-muse-otp")) return 2;
    return 0;
  }
  // Cabang password.
  const passInput = await firstLocator(page, [
    'input[type="password"]',
    'input[name*="pass" i]',
    'input[autocomplete="current-password"]',
  ], 10000);
  if (passInput) {
    const metaPass = process.env.META_PASSWORD;
    if (!metaPass) {
      log("STOP: login Muse minta password, tapi META_PASSWORD belum di-set. Isi di .env, lalu jalankan lagi --mode=swap.");
      return 1;
    }
    log("Login Muse minta password — isi password (nilai tidak di-log).");
    await passInput.fill(metaPass);
    await randDelay(1500, 3000);
    await clickButtonByText(page, [/log ?in/i, /continue/i, /next/i, /sign ?in/i]).catch(() => {});
    try { await passInput.press("Enter"); } catch { /* abaikan */ }
    await randDelay();
    await shot(page, "07-after-muse-password");
    if (await checkGate(page, "07-after-muse-password")) return 2;
    return 0;
  }
  log("STOP: sesudah isi email, Muse tidak menampilkan layar chat, OTP, atau password. Lihat screenshot 06-after-muse-email.");
  return 2;
}

async function doSwap(page, inbox, oldEmail, tempEmail) {
  log(`== SWAP: ${oldEmail} -> ${tempEmail} ==`);
  // 1a. Login Muse dulu.
  await page.goto(MUSE_URL, { waitUntil: "domcontentloaded", timeout: 90000 });
  await randDelay();
  await shot(page, "05-muse-home");
  if (await checkGate(page, "05-muse-home")) return 2;
  const loginRc = await loginMuseIfNeeded(page, inbox, oldEmail, tempEmail);
  if (loginRc !== 0) return loginRc;

  // 1b. Buka Settings di Muse.
  // Koreksi 7 Des 2026 ~10:56 WIB (abdil, sesudah run full STOP di sini):
  // "Settings" TIDAK tampil langsung di halaman utama muse.ai — dia
  // tersembunyi di balik menu (tombol ≡; menurut abdil settingnya di
  // pojok kanan bawah; di screenshot browser abdil menunya kebuka dari
  // tombol ≡ dan isinya ada "Settings Ctrl+,"). Jadi urutan buka:
  // (1) shortcut keyboard Ctrl+, dulu — paling bisa diandalkan;
  // (2) klik tombol menu ≡ lalu klik "Settings" di popup;
  // (3) fallback lama: button/link teks Settings, ikon gear.
  log("Buka Settings Muse...");
  const settingsVisible = async () => {
    try {
      await page.locator("text=General").first().waitFor({ state: "visible", timeout: 6000 });
      return true;
    } catch { return false; }
  };
  let settingsOpened = false;
  // (1) Shortcut Ctrl+, (ditulis di menu Muse sendiri: "Settings Ctrl+,").
  try {
    await page.keyboard.press("Control+,");
    await randDelay(1500, 2500);
    settingsOpened = await settingsVisible();
    if (settingsOpened) log("Settings terbuka lewat shortcut Ctrl+,.");
  } catch { /* lanjut ke cara berikut */ }
  // (2) Klik tombol menu (≡) lalu klik "Settings" di popup.
  if (!settingsOpened) {
    const menuBtn = await firstLocator(page, [
      'button[aria-label*="menu" i]',
      'button[title*="menu" i]',
    ], 5000);
    if (menuBtn) {
      try {
        await menuBtn.click();
        await randDelay(1000, 2000);
        const inMenu =
          await (async () => {
            const item = page.getByRole("menuitem", { name: /settings/i }).first();
            try { await item.waitFor({ state: "visible", timeout: 5000 }); await item.click(); return true; } catch { return false; }
          })()
          || await clickButtonByText(page, [/settings/i])
          || await clickLinkByText(page, [/settings/i])
          || await clickVisibleText(page, "Settings");
        if (inMenu) {
          await randDelay(1500, 2500);
          settingsOpened = await settingsVisible();
          if (settingsOpened) log("Settings terbuka lewat tombol menu + klik Settings.");
        }
      } catch { /* lanjut ke fallback */ }
    }
  }
  // (3) Fallback lama: button/link teks Settings, ikon gear.
  if (!settingsOpened) {
    settingsOpened = await clickButtonByText(page, [/settings/i])
      || await clickLinkByText(page, [/settings/i])
      || await (async () => {
        const gear = page.locator('button[aria-label*="settings" i], [aria-label*="settings" i]').first();
        try { await gear.waitFor({ state: "visible", timeout: 8000 }); await gear.click(); return true; } catch { return false; }
      })();
    if (settingsOpened) {
      await randDelay(1500, 2500);
      settingsOpened = await settingsVisible();
    }
  }
  if (!settingsOpened) {
    log("STOP: Settings di Muse tidak berhasil dibuka (sudah coba Ctrl+,, tombol menu, dan tombol/link Settings). Lihat screenshot 05-muse-home — kirim ke abdil supaya selector diperbaiki.");
    return 2;
  }
  await randDelay();
  await shot(page, "08-muse-settings");
  if (await checkGate(page, "08-muse-settings")) return 2;

  // 1c. Di Settings, pilih General, lalu klik Meta account.
  log("Di Settings: pilih General, lalu Meta account...");
  const generalOpened = await clickButtonByText(page, [/^general$/i, /general/i])
    || await clickLinkByText(page, [/^general$/i, /general/i]);
  if (generalOpened) {
    await randDelay(1000, 2000);
    await shot(page, "09-settings-general");
    if (await checkGate(page, "09-settings-general")) return 2;
  } else {
    log("PERINGATAN: tab General tidak ketemu — mungkin Settings sudah menampilkan General, atau namanya beda. Lanjut cari Meta account.");
  }
  const metaClicked = await clickLinkByText(page, [/meta account/i, /manage.*meta account/i, /meta/i])
    || await clickButtonByText(page, [/meta account/i, /manage.*meta account/i]);
  if (!metaClicked) {
    log("STOP: link/tombol 'Meta account' di Settings > General tidak ditemukan. Lihat screenshot 09-settings-general (atau 08-muse-settings) — kirim ke abdil supaya selector diperbaiki.");
    return 2;
  }
  // Redirect ke Accounts Center bisa buka tab baru atau navigasi di tab yang sama.
  await randDelay(2000, 4000);
  try { await page.waitForURL(/accountscenter\.meta\.com/i, { timeout: 15000 }); } catch { /* mungkin tetap di muse.ai / tab baru */ }
  await shot(page, "10-accounts-center");
  if (await checkGate(page, "10-accounts-center")) return 2;
  log("Redirect Settings -> Meta account berhasil (mendarat di Accounts Center).");

  // 1d. Kalau Accounts Center masih minta login (sesi belum nyambung),
  // login Meta di sini sebagai fallback — normalnya sudah login via Muse.
  // Perintah abdil 7 Des 2026 ~11:12 WIB: "kalau meta accountnya ga
  // login suruh login via email. pake ngewed1@gmail.com otp ada di temp
  // mail, setelah itu ganti aja". Jadi urutannya: isi email OLD_EMAIL,
  // lalu coba OTP dulu (kode Meta dipoll dari inbox temp, tanpa filter
  // alamat — bisa mendarat di abdil1@ dsb). Kalau halaman malah minta
  // password, baru pakai META_PASSWORD sebagai fallback (opsional).
  const emailInput = await firstLocator(page, [
    'input[type="email"]',
    'input[name*="email" i]',
    'input[autocomplete="username"]',
    'input[placeholder*="email" i]',
    'input[inputmode="email"]',
  ], 10000);
  if (emailInput) {
    log(`Accounts Center minta login (fallback) — login via email ${oldEmail}, OTP dari temp mail.`);
    await emailInput.fill(oldEmail);
    await randDelay(1500, 3000);
    await clickButtonByText(page, [/continue/i, /log ?in/i, /next/i, /sign ?in/i]).catch(() => {});
    try { await emailInput.press("Enter"); } catch { /* abaikan */ }
    await randDelay();
    await shot(page, "11-after-meta-email");
    if (await checkGate(page, "11-after-meta-email")) return 2;
    // Cabang OTP dulu — ini jalur utama per perintah abdil.
    const metaOtpInput = await firstLocator(page, [
      'input[autocomplete="one-time-code"]',
      'input[inputmode="numeric"]',
      'input[name*="code" i]',
      'input[name*="otp" i]',
      'input[maxlength="6"]',
    ], 10000);
    if (metaOtpInput) {
      log(`Accounts Center minta OTP. Polling inbox ${tempEmail} (maks 3 menit)...`);
      const metaCode = await inbox.pollOtp(tempEmail, () => log("OTP Meta belum masuk, tunggu 15 detik..."));
      if (!metaCode) {
        log(`STOP: OTP login Meta tidak masuk ke inbox dalam 3 menit (dicek semua alamat @ngewed1.my.id, bukan cuma ${tempEmail}). Cek manual di ${INBOX_URL}.`);
        return 2;
      }
      log(`OTP Meta diterima (6 digit)${inbox.lastCodeTo ? ` — masuk ke ${inbox.lastCodeTo}` : ""}.`);
      await metaOtpInput.fill(metaCode);
      await randDelay(1500, 3000);
      await clickButtonByText(page, [/verify/i, /continue/i, /submit/i, /log ?in/i, /next/i]).catch(() => {});
      try { await metaOtpInput.press("Enter"); } catch { /* abaikan */ }
      await randDelay();
      await shot(page, "11-after-login");
      if (await checkGate(page, "11-after-login")) return 2;
      log("Login Meta via email + OTP berhasil (Accounts Center).");
    } else {
      // Cabang password — fallback kalau halaman minta password, bukan OTP.
      const passInput = await firstLocator(page, [
        'input[type="password"]',
        'input[name*="pass" i]',
        'input[autocomplete="current-password"]',
      ], 10000);
      if (!passInput) {
        log("STOP: sesudah isi email, Accounts Center tidak menampilkan input OTP atau password. Lihat screenshot 11-after-meta-email.");
        return 2;
      }
      const metaPass = process.env.META_PASSWORD;
      if (!metaPass) {
        log("STOP: halaman Accounts Center minta password, tapi META_PASSWORD belum di-set. Isi di .env, lalu jalankan lagi --mode=swap.");
        return 1;
      }
      log("Accounts Center minta password (fallback) — isi password (nilai tidak di-log).");
      await passInput.fill(metaPass);
      await randDelay(1500, 3000);
      await clickButtonByText(page, [/log ?in/i, /continue/i, /next/i]).catch(() => {});
      try { await passInput.press("Enter"); } catch { /* abaikan */ }
      await randDelay();
      await shot(page, "11-after-login");
      if (await checkGate(page, "11-after-login")) return 2;
      log("Login Meta via email + password berhasil (Accounts Center, fallback).");
    }
  } else {
    log("Sudah login di Accounts Center (tidak ada form login).");
  }

  // 1e. Alur tambah email — PERSIS screenshot abdil 7 Des 2026 (jam 10:10-10:12 WIB).
  // Tombol "Add email" TIDAK ADA di halaman ini; alur yang benar:
  //   (a) Dialog "Your account": klik baris email paling atas (email default).
  //   (b) Dialog "Default contact info": klik link "Add or edit contact info".
  //   (c) Dialog "Contact info": klik tombol "Add new contact info".
  //   (d) Pilih "Email", lalu isi TEMP_EMAIL.
  // Email default yang tampil di layar dicatat sebagai email lama — di
  // screenshot abdil yang tampil ab.dil@mail.com (bukan OLD_EMAIL di .env),
  // jadi bot memakai YANG TAMPIL DI LAYAR sebagai target hapus di 1h.
  await shot(page, "12-contact-info");
  if (await checkGate(page, "12-contact-info")) return 2;
  const emailsSeen = await detectEmailsOnPage(page);
  const detectedOld = emailsSeen.includes(oldEmail)
    ? oldEmail
    : (emailsSeen.length ? emailsSeen[0] : null);
  if (detectedOld) {
    log(`Email default yang tampil di layar: ${detectedOld}${detectedOld !== oldEmail ? ` (BEDA dari OLD_EMAIL ${oldEmail} — yang tampil di layar yang dipakai sebagai email lama)` : ""}`);
  } else {
    log("PERINGATAN: tidak ada alamat email yang terdeteksi di halaman Accounts Center.");
  }
  // (a) Klik baris email paling atas di dialog "Your account".
  let rowClicked = false;
  if (detectedOld) rowClicked = await clickVisibleText(page, detectedOld, 8000);
  if (!rowClicked) {
    // Fallback: baris mana pun yang memuat "@" di dialog Your account.
    log("PERINGATAN: baris email tidak ketemu lewat teks — coba lanjut, mungkin dialog sudah di tempat yang benar.");
  }
  await randDelay();
  await shot(page, "12b-default-contact-info");
  if (await checkGate(page, "12b-default-contact-info")) return 2;
  // (b) Dialog "Default contact info": klik "Add or edit contact info".
  const editClicked = await clickButtonByText(page, [/add or edit contact info/i])
    || await clickLinkByText(page, [/add or edit contact info/i])
    || await clickVisibleText(page, "Add or edit contact info");
  if (!editClicked) {
    log("STOP: link 'Add or edit contact info' tidak ditemukan. Lihat screenshot 12b-default-contact-info — kirim ke abdil supaya selector diperbaiki.");
    return 2;
  }
  await randDelay();
  await shot(page, "12c-contact-info-list");
  if (await checkGate(page, "12c-contact-info-list")) return 2;
  // (c) Dialog "Contact info": klik "Add new contact info".
  const addNewClicked = await clickButtonByText(page, [/add new contact info/i])
    || await clickLinkByText(page, [/add new contact info/i])
    || await clickVisibleText(page, "Add new contact info");
  if (!addNewClicked) {
    log("STOP: tombol 'Add new contact info' tidak ditemukan. Lihat screenshot 12c-contact-info-list — kirim ke abdil supaya selector diperbaiki.");
    return 2;
  }
  await randDelay();
  await shot(page, "12d-add-contact-choice");
  if (await checkGate(page, "12d-add-contact-choice")) return 2;
  // (d) Pilih "Email" (pilihannya Email / nomor HP) — kalau langsung muncul
  // form email, langkah ini dilewati begitu saja.
  const emailChoice = await clickButtonByText(page, [/^email$/i, /add email/i, /email address/i])
    || await clickLinkByText(page, [/^email$/i, /add email/i])
    || await clickVisibleText(page, "Email", 4000);
  if (emailChoice) log("Pilihan 'Email' dipilih.");
  await randDelay(1000, 2000);
  await shot(page, "12e-add-email-form");
  if (await checkGate(page, "12e-add-email-form")) return 2;

  // 1f. Isi email temp di form.
  const newEmailInput = await firstLocator(page, [
    'input[type="email"]',
    'input[name*="email" i]',
    'input[autocomplete="email"]',
    'input[placeholder*="email" i]',
  ]);
  if (!newEmailInput) { log("STOP: input email baru tidak muncul. Lihat screenshot 12-contact-info."); return 2; }
  await newEmailInput.fill(tempEmail);
  log(`Email temp diisi: ${tempEmail}`);
  await randDelay(1500, 3000);
  await clickButtonByText(page, [/add/i, /continue/i, /next/i, /confirm/i, /save/i]).catch(() => {});
  try { await newEmailInput.press("Enter"); } catch { /* abaikan */ }
  await randDelay();
  await shot(page, "13-after-add-email");
  if (await checkGate(page, "13-after-add-email")) return 2;

  // 1g. OTP verifikasi email baru (masuk ke inbox temp).
  const otpInput = await firstLocator(page, [
    'input[autocomplete="one-time-code"]',
    'input[inputmode="numeric"]',
    'input[name*="code" i]',
    'input[name*="otp" i]',
    'input[maxlength="6"]',
  ], 60000);
  if (!otpInput) {
    log("STOP: input OTP verifikasi email tidak muncul (mungkin email langsung terverifikasi / halaman berubah). Lihat screenshot 13-after-add-email.");
    return 2;
  }
  log(`Input OTP muncul. Polling inbox ${tempEmail} (maks 3 menit)...`);
  const code = await inbox.pollOtp(tempEmail, () => log("OTP belum masuk, tunggu 15 detik..."));
  if (!code) {
    log(`STOP: OTP tidak masuk ke inbox dalam 3 menit (dicek semua alamat @ngewed1.my.id). Cek manual di ${INBOX_URL} — ingat domain ngewed1.my.id sudah LAKU, routing bisa diambil alih pemilik baru.`);
    return 2;
  }
  log(`OTP diterima (6 digit)${inbox.lastCodeTo ? ` — masuk ke ${inbox.lastCodeTo}` : ""}.`);
  await otpInput.fill(code);
  await randDelay(1500, 3000);
  await clickButtonByText(page, [/verify/i, /confirm/i, /continue/i, /submit/i, /next/i]).catch(() => {});
  try { await otpInput.press("Enter"); } catch { /* abaikan */ }
  await randDelay();
  await shot(page, "14-after-otp");
  if (await checkGate(page, "14-after-otp")) return 2;
  log(`Email temp ${tempEmail} terverifikasi.`);

  // 1h. Hapus email lama — caranya PERSIS screenshot abdil 7 Des 2026:
  //   buka lagi daftar "Contact info", klik baris email lama -> dialog
  //   detail email itu -> klik "Delete email" (merah) -> konfirmasi.
  // Email lama = yang terdeteksi tampil di layar saat 1e (detectedOld),
  // kalau tidak terdeteksi pakai OLD_EMAIL.
  const deleteTarget = detectedOld || oldEmail;
  log(`Menghapus email lama ${deleteTarget}...`);
  try {
    await page.goto(`${ACCOUNTS_CENTER_URL}account_overview/contact_points`, { waitUntil: "domcontentloaded", timeout: 90000 });
  } catch { /* lanjut dengan halaman saat ini */ }
  await randDelay();
  await shot(page, "15-contact-list-before-delete");
  if (await checkGate(page, "15-contact-list-before-delete")) return 2;
  const rowClicked2 = await clickVisibleText(page, deleteTarget, 10000);
  if (!rowClicked2) {
    log(`STOP: baris email ${deleteTarget} tidak ditemukan di daftar Contact info. Email temp SUDAH ditambahkan — hapus email lama MANUAL di Accounts Center, lalu lanjut --mode=redeem. Lihat screenshot 15-contact-list-before-delete.`);
    return 2;
  }
  await randDelay();
  await shot(page, "15b-email-detail");
  if (await checkGate(page, "15b-email-detail")) return 2;
  const delClicked = await clickButtonByText(page, [/delete email/i])
    || await clickLinkByText(page, [/delete email/i])
    || await clickVisibleText(page, "Delete email");
  if (!delClicked) {
    log(`STOP: tombol 'Delete email' untuk ${deleteTarget} tidak ditemukan. Email temp SUDAH ditambahkan — hapus email lama MANUAL di Accounts Center, lalu lanjut --mode=redeem. Lihat screenshot 15b-email-detail.`);
    return 2;
  }
  await randDelay();
  await shot(page, "16-after-delete-click");
  // Konfirmasi penghapusan kalau ada dialog konfirmasi.
  await clickButtonByText(page, [/^delete$/i, /delete email/i, /confirm/i, /remove/i, /yes,? delete/i]).catch(() => {});
  await randDelay();
  await shot(page, "16b-after-delete-confirm");
  if (await checkGate(page, "16b-after-delete-confirm")) return 2;
  log(`SWAP SELESAI: ${deleteTarget} diganti ${tempEmail}. Gmail ${deleteTarget} seharusnya sudah bebas.`);
  return 0;
}

// ---------- langkah 2: REDEEM invite code ----------
async function doRedeem(page, inviteCode) {
  log("== REDEEM invite code ==");
  if (!inviteCode) {
    log("ERROR: invite code belum ada. Jalankan dengan --invite-code KODE atau set env INVITE_CODE. Kode TIDAK BOLEH ditebak/dibuat-buat.");
    return 1;
  }
  await page.goto(MUSE_URL, { waitUntil: "domcontentloaded", timeout: 90000 });
  await randDelay();
  await shot(page, "20-muse-home");
  if (await checkGate(page, "20-muse-home")) return 2;

  // Cari field redeem / invite code (best-effort — lokasi pastinya belum terverifikasi).
  const codeInput = await firstLocator(page, [
    'input[name*="invite" i]',
    'input[name*="code" i]',
    'input[placeholder*="invite" i]',
    'input[placeholder*="code" i]',
    'input[autocomplete="one-time-code"]',
  ], 15000);
  if (!codeInput) {
    // Coba buka menu/link redeem dulu.
    const opened = await clickLinkByText(page, [/redeem/i, /invite/i])
      || await clickButtonByText(page, [/redeem/i, /invite/i, /have a code/i, /enter code/i]);
    if (opened) {
      await randDelay();
      await shot(page, "21-redeem-page");
      if (await checkGate(page, "21-redeem-page")) return 2;
    }
  }
  const input = codeInput || await firstLocator(page, [
    'input[name*="invite" i]',
    'input[name*="code" i]',
    'input[placeholder*="invite" i]',
    'input[placeholder*="code" i]',
  ], 15000);
  if (!input) {
    log("STOP: field invite code tidak ditemukan di muse.ai. Lihat screenshot 20/21 — kirim ke abdil supaya selector/lokasi redeem diperbaiki. Invite code TIDAK dipakai (tidak di-log).");
    return 2;
  }
  await input.fill(inviteCode);
  log("Invite code terisi (nilai tidak di-log).");
  await randDelay(1500, 3000);
  await clickButtonByText(page, [/redeem/i, /claim/i, /apply/i, /submit/i, /continue/i]).catch(() => {});
  try { await input.press("Enter"); } catch { /* abaikan */ }
  await randDelay();
  await shot(page, "22-after-redeem");
  if (await checkGate(page, "22-after-redeem")) return 2;
  log("REDEEM SELESAI (tidak ada gate / penolakan terlihat). Cek manual apakah invite benar-benar terpakai.");
  return 0;
}

// ---------- langkah 3: LOGOUT dari Muse ----------
async function doLogout(page) {
  log("== LOGOUT ==");
  await page.goto(MUSE_URL, { waitUntil: "domcontentloaded", timeout: 90000 });
  await randDelay();
  const clicked = await clickButtonByText(page, [/log ?out/i, /sign ?out/i])
    || await clickLinkByText(page, [/log ?out/i, /sign ?out/i]);
  if (!clicked) {
    // Coba lewat menu profil/avatar dulu.
    const menu = await firstLocator(page, [
      'button[aria-label*="profile" i]',
      'button[aria-label*="account" i]',
      'button[aria-label*="menu" i]',
      '[data-testid*="profile" i]',
    ], 8000);
    if (menu) {
      await menu.click();
      await randDelay(1000, 2000);
      await clickButtonByText(page, [/log ?out/i, /sign ?out/i]).catch(() => {});
      await clickLinkByText(page, [/log ?out/i, /sign ?out/i]).catch(() => {});
    }
  }
  await randDelay();
  await shot(page, "30-after-logout");
  log("Logout dicoba (cek screenshot 30 — kalau masih login, logout manual lalu jalankan --mode=register).");
  return 0;
}

// ---------- langkah 4: REGISTER ulang pakai Gmail yang sudah bebas ----------
async function doRegister(page, context, inbox, oldEmail, tempEmail) {
  log(`== REGISTER ulang pakai ${oldEmail} ==`);
  await page.goto(MUSE_URL, { waitUntil: "domcontentloaded", timeout: 90000 });
  await randDelay();
  await shot(page, "40-register-home");
  if (await checkGate(page, "40-register-home")) return 2;

  const emailInput = await firstLocator(page, [
    'input[type="email"]',
    'input[name*="email" i]',
    'input[autocomplete="email"]',
    'input[placeholder*="email" i]',
    'input[inputmode="email"]',
  ]);
  if (!emailInput) {
    log("STOP: input email pendaftaran tidak ditemukan. Lihat screenshot 40-register-home.");
    return 2;
  }
  await emailInput.fill(oldEmail);
  log(`Email pendaftaran terisi: ${oldEmail}`);
  await randDelay(1500, 3000);
  await clickButtonByText(page, [/continue/i, /sign up/i, /create account/i, /get started/i, /next/i]).catch(() => {});
  try { await emailInput.press("Enter"); } catch { /* abaikan */ }
  await randDelay();
  await shot(page, "41-after-email");
  if (await checkGate(page, "41-after-email")) return 2;

  // OTP pendaftaran dikirim Meta ke Gmail, yang ter-forward ke TEMP_EMAIL.
  const otpInput = await firstLocator(page, [
    'input[autocomplete="one-time-code"]',
    'input[inputmode="numeric"]',
    'input[name*="code" i]',
    'input[name*="otp" i]',
    'input[maxlength="6"]',
  ], 60000);
  if (!otpInput) {
    log("STOP: input OTP tidak muncul (mungkin halaman berubah). Lihat screenshot 41-after-email.");
    return 2;
  }
  log(`Input OTP muncul. Polling inbox ${tempEmail} (OTP diteruskan dari Gmail, maks 3 menit)...`);
  const code = await inbox.pollOtp(tempEmail, () => log("OTP belum masuk, tunggu 15 detik..."));
  if (!code) {
    log(`STOP: OTP tidak masuk ke inbox dalam 3 menit (dicek semua alamat @ngewed1.my.id). Cek manual di ${INBOX_URL} dan di Gmail ${oldEmail} (filter forward ke ${tempEmail}).`);
    return 2;
  }
  log(`OTP diterima (6 digit)${inbox.lastCodeTo ? ` — masuk ke ${inbox.lastCodeTo}` : ""}.`);
  await otpInput.fill(code);
  await randDelay(1500, 3000);
  await clickButtonByText(page, [/verify/i, /continue/i, /submit/i, /next/i]).catch(() => {});
  try { await otpInput.press("Enter"); } catch { /* abaikan */ }
  await randDelay();
  await shot(page, "42-after-otp");
  if (await checkGate(page, "42-after-otp")) return 2;

  // Tanggal lahir 1 Jan 2000.
  const dateInput = await firstLocator(page, [
    'input[type="date"]',
    'select[name*="month" i]',
    'input[name*="birth" i]',
    'input[placeholder*="birth" i]',
    'input[inputmode="numeric"]',
  ], 30000);
  if (dateInput) {
    const tag = await dateInput.evaluate((el) => el.tagName.toLowerCase());
    const type = await dateInput.evaluate((el) => el.getAttribute("type") || "");
    if (tag === "input" && type === "date") {
      await dateInput.fill("2000-01-01");
    } else {
      log("Form tanggal lahir bukan input date tunggal — coba isi via select.");
      const selects = page.locator("select");
      const n = await selects.count();
      if (n >= 3) {
        await selects.nth(0).selectOption({ label: DOB.day }).catch(() => {});
        await selects.nth(1).selectOption({ label: DOB.month }).catch(() => {});
        await selects.nth(2).selectOption({ label: DOB.year }).catch(() => {});
      } else {
        log("STOP: form tanggal lahir tidak dikenali. Lihat screenshot 42-after-otp.");
        return 2;
      }
    }
    log("Tanggal lahir terisi (1 Jan 2000).");
    await randDelay(1500, 3000);
    await clickButtonByText(page, [/continue/i, /next/i, /confirm/i, /submit/i]).catch(() => {});
    try { await page.keyboard.press("Enter"); } catch { /* abaikan */ }
    await randDelay();
    await shot(page, "43-after-dob");
  } else {
    log("Input tanggal lahir tidak ditemukan — mungkin langkah ini dilewati / halaman berubah. Lihat screenshot 42-after-otp.");
    await shot(page, "43-no-dob");
  }

  const gate = await checkGate(page, "43-after-dob");
  if (gate) return 2;
  const composer = page.locator('textarea, [contenteditable="true"]').first();
  let hasComposer = false;
  try {
    await composer.waitFor({ state: "visible", timeout: 10000 });
    hasComposer = true;
  } catch { hasComposer = false; }
  if (hasComposer) {
    log("REGISTRASI BERHASIL sampai layar chat. Menyimpan session...");
    await saveSession(context, oldEmail);
    await shot(page, "44-success");
    return 0;
  }
  log("STOP: status akhir tidak dikenali (bukan chat, bukan gate yang dikenal). Lihat screenshot 43-after-dob.");
  return 2;
}

// ---------- mode tanpa browser ----------
// --check-inbox: login inbox + tampilkan email terbaru ke TEMP_EMAIL.
async function runCheckInbox() {
  const tempEmail = TEMP_EMAIL;
  const inbox = new InboxClient({ baseUrl: INBOX_URL, password: process.env.INBOX_PASSWORD });
  log(`Check-inbox: login ke ${INBOX_URL} ...`);
  await inbox.login();
  log("Login inbox OK.");
  const rows = await inbox.latestEmails(tempEmail, 5);
  log(`Email terbaru ke ${tempEmail}: ${rows.length} email.`);
  for (const r of rows) {
    // Hanya tampilkan pengirim + subjek + tanggal — JANGAN isi email / OTP.
    log(`  - dari ${r.from || "(tanpa pengirim)"} | ${r.subject || "(tanpa subjek)"} | ${r.date || ""}`);
  }
  if (rows.length === 0) log("Inbox kosong untuk alamat ini (belum ada email masuk).");
  return 0;
}

// --dry-run: cek inbox + proxy + Chrome, tanpa browser.
async function runDryRun() {
  log("Dry-run: cek inbox + proxy + Chrome (tanpa browser)...");
  try {
    await runCheckInbox();
  } catch (e) {
    log(`Dry-run GAGAL di cek inbox: ${e.message}`);
    return 1;
  }
  const exe = resolveChrome();
  if (exe) {
    log(`Chrome ditemukan: ${exe}`);
    try {
      const v = execSync(`"${exe}" --version`, { encoding: "utf8", timeout: 15000 }).trim();
      log(`Versi Chrome: ${v}`);
    } catch { log("PERINGATAN: chrome --version gagal dijalankan."); }
  } else {
    log("PERINGATAN: Chrome tidak ketemu di lokasi umum. Pastikan Google Chrome terinstall di PC, atau set CHROME_PATH di .env ke chrome.exe. (Fallback channel 'chrome' tetap dicoba saat run browser.)");
  }
  const proxy = proxyConfig();
  if (!proxy) {
    log("Proxy: tidak dipakai (PROXY_PASS kosong — bot akan jalan direct).");
  } else {
    log(`Proxy: cek koneksi TCP ke ${proxy.server} ...`);
    const u = new URL(proxy.server);
    const ok = await new Promise((resolve) => {
      const sock = net.connect(Number(u.port || 8080), u.hostname);
      sock.setTimeout(10000);
      sock.on("connect", () => { sock.destroy(); resolve(true); });
      sock.on("timeout", () => { sock.destroy(); resolve(false); });
      sock.on("error", () => resolve(false));
    });
    log(ok ? "Proxy: TCP tersambung." : "Proxy: TCP GAGAL tersambung (cek internet / password proxy / host).");
    if (!ok) return 1;
  }
  log("Dry-run SELESAI.");
  return 0;
}

// ---------- main ----------
async function main() {
  const args = parseArgs();
  const oldEmail = args.email || OLD_EMAIL;
  // Resolve ulang di sini (sesudah parseArgs) supaya --temp-index kebaca.
  if (!args.tempEmail) TEMP_EMAIL = resolveTempEmail().email;
  const tempEmail = args.tempEmail || TEMP_EMAIL;
  const poolInfo = resolveTempEmail();
  const inviteCode = args.inviteCode || process.env.INVITE_CODE || null;
  const mode = args.mode.toLowerCase();
  if (!["swap", "redeem", "register", "full"].includes(mode)) {
    log(`ERROR: --mode tidak dikenal: ${mode}. Pakai swap | redeem | register | full.`);
    return 1;
  }
  log(`muse-autoreg-pc mulai (run ${runId}). Mode: ${args.checkInbox ? "check-inbox" : args.dryRun ? "dry-run" : mode}.`);
  log(`Akun lama: ${oldEmail} | Email temp: ${tempEmail} | Inbox: ${INBOX_URL}`);
  if (!args.tempEmail && poolInfo.isPool) log(`Pool temp-email: ${TEMP_EMAIL_PREFIX}${TEMP_EMAIL_START}..${TEMP_EMAIL_END}@${TEMP_EMAIL_DOMAIN} — run ini pakai nomor ${poolInfo.index}, sesudah 100 balik ke ${TEMP_EMAIL_START} (indeks tersimpan di temp-email-index.json).`);

  if (args.checkInbox) return runCheckInbox();
  if (args.dryRun) return runDryRun();

  // Inbox dibutuhkan semua mode browser (OTP swap + OTP register).
  const inbox = new InboxClient({ baseUrl: INBOX_URL, password: process.env.INBOX_PASSWORD });
  try {
    await inbox.login();
    log("Login inbox OK.");
  } catch (e) {
    log(`ERROR: ${e.message}`);
    return 1;
  }

  const launched = await launchBrowser(args);
  if (!launched) return 1;
  const { browser, context, page } = launched;

  try {
    if (mode === "swap" || mode === "full") {
      const rc = await doSwap(page, inbox, oldEmail, tempEmail);
      if (rc !== 0) return rc;
      // Swap berhasil = alamat temp ini sudah terpakai di akun itu,
      // jadi majukan indeks pool supaya run berikut pakai nomor selanjutnya.
      const used = tempEmail.match(new RegExp(`^${TEMP_EMAIL_PREFIX}(\\d+)@${TEMP_EMAIL_DOMAIN.replace(/\./g, "\\.")}$`));
      if (used) {
        const next = advanceTempEmailIndex(Number.parseInt(used[1], 10));
        if (next) log(`Indeks pool temp-email dimajukan: run berikut pakai ${TEMP_EMAIL_PREFIX}${next}@${TEMP_EMAIL_DOMAIN}.`);
      }
    }
    // Urutan full BARU (perintah abdil 7 Des 2026 ~11:12 WIB):
    // swap -> LOGOUT -> redeem -> register. Redeem TIDAK lagi
    // sebelum logout — "kalo setelah logout redem invit code".
    if (mode === "full") {
      await doLogout(page);
    }
    if (mode === "redeem" || mode === "full") {
      const rc = await doRedeem(page, inviteCode);
      if (rc !== 0) return rc;
    }
    if (mode === "register" || mode === "full") {
      // Mode register sendiri: pastikan sesi lama sudah logout dulu.
      // Mode full: sudah logout sebelum redeem, jadi jangan logout lagi.
      if (mode === "register") await doLogout(page);
      const rc = await doRegister(page, context, inbox, oldEmail, tempEmail);
      if (rc !== 0) return rc;
    }
    log("SEMUA LANGKAH SELESAI. Nama tampilan akun baru (kalau diminta): " + randomName());
    return 0;
  } finally {
    await browser.close();
  }
}

main()
  .then((code) => {
    log(`Selesai. Exit code ${code}. Log: logs/run-${runId}.log`);
    process.exit(code);
  })
  .catch((err) => {
    log(`ERROR: ${err.message}`);
    process.exit(1);
  });
