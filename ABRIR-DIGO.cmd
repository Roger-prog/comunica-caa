@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Instale o Node.js 24 antes de abrir o Digo.
  pause
  exit /b 1
)
if not exist "node_modules\.bin\vite.cmd" (
  echo Instalando dependencias. Aguarde...
  call npm.cmd ci
  if errorlevel 1 (
    echo Nao foi possivel instalar as dependencias.
    pause
    exit /b 1
  )
)
echo.
echo Quando o servidor iniciar, abra o endereco Local mostrado no terminal.
echo Entre com sua conta Supabase. Configure .env.local antes de iniciar.
echo Mantenha esta janela aberta enquanto usar o aplicativo.
echo.
call npm.cmd run dev
pause
