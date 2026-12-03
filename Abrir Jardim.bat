@echo off
setlocal
cd /d "%~dp0"
where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js com npm precisa estar instalado para abrir o jardim.
  pause
  exit /b 1
)
if not exist node_modules\vite\bin\vite.js (
  call npm ci
  if errorlevel 1 goto error
)
if not exist dist\index.html (
  call npm run build
  if errorlevel 1 goto error
)
call npm run preview -- --strictPort --open
if errorlevel 1 goto error
exit /b 0
:error
echo Nao foi possivel iniciar o jardim. Confira a mensagem acima.
pause
exit /b 1
