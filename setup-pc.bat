@echo off
REM setup-pc.bat — setup sekali saja di PC Windows.
REM Jalankan dari dalam folder repo ini (double-click, atau dari cmd):
REM   setup-pc.bat
REM Script ini TIDAK download Chromium terpisah — bot memakai Google Chrome
REM yang sudah terinstall di PC (via playwright-core + channel 'chrome').
setlocal

echo == 1. Cek Node.js ==
node --version >nul 2>&1
if errorlevel 1 (
  echo.
  echo Node.js BELUM terinstall di PC ini.
  echo Install dulu Node.js LTS dari https://nodejs.org/ ^(pilih "LTS", ^)
  echo lalu jalankan lagi setup-pc.bat ini.
  echo.
  pause
  exit /b 1
)
node --version
echo.

echo == 2. Cek Google Chrome ==
set "CHROME_EXE="
if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" set "CHROME_EXE=C:\Program Files\Google\Chrome\Application\chrome.exe"
if exist "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe" set "CHROME_EXE=C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
if "%CHROME_EXE%"=="" (
  echo.
  echo PERINGATAN: Google Chrome tidak ketemu di lokasi umum.
  echo Install dulu Google Chrome dari https://www.google.com/chrome/
  echo lalu jalankan lagi setup-pc.bat ini.
  echo.
  pause
  exit /b 1
)
"%CHROME_EXE%" --version
echo.

echo == 3. Install dependensi Node (playwright-core saja, TANPA download browser) ==
call npm install
if errorlevel 1 (
  echo.
  echo npm install GAGAL. Cek koneksi internet, lalu jalankan lagi setup-pc.bat.
  echo.
  pause
  exit /b 1
)
echo.

echo == 4. Siapkan file .env ==
if not exist .env (
  copy .env.example .env >nul
  echo File .env dibuat dari .env.example — ISI DULU sebelum jalan:
  echo   notepad .env
  echo   Wajib: INBOX_PASSWORD, META_PASSWORD, INVITE_CODE
  echo   Opsional: PROXY_PASS (kalau kosong, bot jalan direct tanpa proxy)
) else (
  echo File .env sudah ada — cek isinya sebelum jalan.
)
echo.

echo == 5. Tes tanpa browser ==
call node bot.js --dry-run
if errorlevel 1 (
  echo.
  echo Dry-run gagal — baca pesannya di atas, perbaiki .env / koneksi,
  echo lalu coba lagi:  node bot.js --dry-run
  echo.
  pause
  exit /b 1
)

echo.
echo SELESAI. Lanjut ke TUTORIAL.md bagian "Menjalankan bot".
pause
