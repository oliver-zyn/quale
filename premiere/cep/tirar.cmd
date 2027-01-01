@echo off
rem Tira o painel "%NOME%" do Premiere.
rem Devolve o PlayerDebugMode ao que era, a não ser que outro painel ainda precise dele.
rem Não mexe em nenhum outro painel nem nos seus projetos.
setlocal
chcp 65001 >nul
set "REG=reg"
set "EXTENSOES=%APPDATA%\Adobe\CEP\extensions"
set "DO_SISTEMA=%CommonProgramFiles%\Adobe\CEP\extensions"
set "DO_SISTEMA_32=%CommonProgramFiles(x86)%\Adobe\CEP\extensions"
set "DESTINO=%EXTENSOES%\%ID%"
set "ANTES=%DESTINO%\antes.txt"
set "VELHO=%APPDATA%\Adobe\CEP\%ID%.saindo"
set "CHAVE=HKCU\Software\Adobe\CSXS.12"

if not exist "%DESTINO%" (
  echo O painel não está instalado.
  goto fim
)

set "ESTADO="
if exist "%ANTES%" for /f "usebackq delims=" %%a in ("%ANTES%") do set "ESTADO=%%a"

rem A pasta sai inteira ou, com o Premiere aberto, não muda nada, nem o registro.
if exist "%VELHO%" rmdir /s /q "%VELHO%"
move "%DESTINO%" "%VELHO%" >nul 2>&1
if exist "%DESTINO%" (
  echo Não deu para tirar a pasta do painel. Feche o Premiere e rode de novo.
  goto fim
)
if not defined ESTADO goto apagar

rem Painel sem assinatura (sem META-INF\signatures.xml) só abre com o PlayerDebugMode ligado.
set "OUTRO="
for /d %%d in ("%EXTENSOES%\*") do if not exist "%%d\META-INF\signatures.xml" set "OUTRO=%%~nxd"
for /d %%d in ("%DO_SISTEMA%\*") do if not exist "%%d\META-INF\signatures.xml" set "OUTRO=%%~nxd"
for /d %%d in ("%DO_SISTEMA_32%\*") do if not exist "%%d\META-INF\signatures.xml" set "OUTRO=%%~nxd"
if defined OUTRO (
  echo O PlayerDebugMode continua ligado: outro painel precisa dele.
  goto apagar
)
if "%ESTADO%"=="SEM_CHAVE" goto sem_valor
if "%ESTADO%"=="SEM_VALOR" goto sem_valor
for /f "tokens=1,*" %%a in ("%ESTADO%") do (
  %REG% add "%CHAVE%" /v PlayerDebugMode /t %%a /d "%%b" /f >nul
)
goto apagar

:sem_valor
%REG% delete "%CHAVE%" /v PlayerDebugMode /f >nul 2>&1
if not "%ESTADO%"=="SEM_CHAVE" goto apagar
rem A chave não existia: sai também, se ninguém guardou mais nada nela.
%REG% query "%CHAVE%" 2>nul | findstr /i "HKEY_ REG_" >nul
if errorlevel 1 %REG% delete "%CHAVE%" /f >nul 2>&1

:apagar
rmdir /s /q "%VELHO%"
echo Pronto. O painel saiu do Premiere.

:fim
echo.
pause
