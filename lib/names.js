// Daftar nama wanita Indonesia (nama depan + nama belakang) untuk
// generate nama tampilan / alamat email natural, mis. sari.kusuma@....
// Hanya dipakai untuk memilih nama; tidak ada data pribadi di sini.
//
// CATATAN: domain default di sini BUKAN ngewed4.my.id lagi — domain itu
// sudah mati / di-flag IG (dihapus 5 Des 2026). Default baru ngewed11.my.id
// (salah satu dari 17 domain aktif inbox ngewed3-inbox). Untuk alur swap
// utama bot ini, email yang dipakai tetap abdil@ngewed1.my.id (env
// TEMP_EMAIL) dan pendaftaran ulang pakai ngewed1@gmail.com yang sudah
// dibebaskan — file ini hanya cadangan untuk nama tampilan akun baru.
const FIRST = [
  "sari", "dewi", "putri", "ayu", "rina", "maya", "intan", "ratna",
  "sekar", "nadia", "kirana", "wulan", "lestari", "fitri", "sinta",
  "dian", "rani", "tania", "melati", "bunga", "citra", "laras",
  "nabila", "zahra", "amanda", "farah", "dina", "lia",
  "mega", "yuni", "anis", "ratih", "puspa", "wulandari",
  "kartika", "anggun", "indah", "salsabila", "diva",
];

const LAST = [
  "kusuma", "lestari", "maharani", "puspita", "rahmawati", "wijaya",
  "handayani", "saputri", "anggraini", "utami", "pratiwi", "nugroho",
  "santoso", "hidayat", "pratama", "setiawan", "gunawan", "saputra",
  "wulandari", "kartika", "sari", "dewi", "ramadhani",
  "firmansyah", "maulana", "permata", "anggraini",
];

const DEFAULT_DOMAIN = "ngewed11.my.id";

function randomName(rng = Math.random) {
  const first = FIRST[Math.floor(rng() * FIRST.length)];
  const last = LAST[Math.floor(rng() * LAST.length)];
  return `${first}.${last}`;
}

function randomEmail(domain = DEFAULT_DOMAIN, rng = Math.random) {
  return `${randomName(rng)}@${domain}`;
}

module.exports = { FIRST, LAST, DEFAULT_DOMAIN, randomName, randomEmail };
