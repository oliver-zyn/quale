@echo off
rem Instala o painel "%NOME%" no Premiere, só para este usuário do Windows.
rem Faz duas coisas, e o tirar.cmd desfaz as duas:
rem   1. copia a pasta "painel" para %APPDATA%\Adobe\CEP\extensions
rem   2. liga PlayerDebugMode, que deixa o Premiere abrir painéis sem assinatura
setlocal
chcp 65001 >nul
set "REG=reg"
set "ORIGEM=%~dp0painel"
set "DESTINO=%APPDATA%\Adobe\CEP\extensions\%ID%"
set "ANTES=%DESTINO%\antes.txt"
rem Fora da pasta de extensões, para o Premiere não abrir a versão que está saindo.
set "VELHO=%APPDATA%\Adobe\CEP\%ID%.saindo"
set "CHAVE=HKCU\Software\Adobe\CSXS.12"

if not exist "%ORIGEM%\CSXS\manifest.xml" (
  echo Não achei a pasta "painel" ao lado deste arquivo. Se ela veio num zip, extraia tudo antes.
  goto fim
)

rem Como a chave estava antes. Numa segunda instalação, vale o que a primeira anotou.
set "ESTADO="
if exist "%ANTES%" for /f "usebackq delims=" %%a in ("%ANTES%") do set "ESTADO=%%a"
if defined ESTADO goto copiar
set "ESTADO=SEM_CHAVE"
%REG% query "%CHAVE%" >nul 2>&1
if not errorlevel 1 set "ESTADO=SEM_VALOR"
for /f "tokens=1,2,*" %%a in ('%REG% query "%CHAVE%" /v PlayerDebugMode 2^>nul') do (
  if /i "%%a"=="PlayerDebugMode" set "ESTADO=%%b %%c"
)

:copiar
rem A pasta muda de lugar inteira ou, com o Premiere aberto, não muda nada.
if exist "%VELHO%" rmdir /s /q "%VELHO%"
if exist "%DESTINO%" move "%DESTINO%" "%VELHO%" >nul 2>&1
if exist "%DESTINO%" (
  echo Não deu para trocar a versão anterior. Feche o Premiere e rode de novo.
  goto fim
)
if exist "%VELHO%" rmdir /s /q "%VELHO%"
mkdir "%DESTINO%"
>"%ANTES%" echo %ESTADO%
xcopy "%ORIGEM%" "%DESTINO%" /e /i /y /q >nul
if errorlevel 1 (
  echo Não deu para copiar o painel.
  goto fim
)
%REG% add "%CHAVE%" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul
if errorlevel 1 (
  echo O painel foi copiado, mas não deu para ligar o PlayerDebugMode.
  goto fim
)
echo Pronto. Abra o Premiere e vá em Janela, Extensões, %NOME%.

:fim
echo.
pause
