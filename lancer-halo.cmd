@echo off
rem Halo V4 - lance le Halo compilé
rem (les extensions intégrées - accueil, boucliers, thème, uBlock - sont chargées par Halo lui-même
rem  depuis le dossier halo_extensions à côté de chrome.exe)

rem (meme disque que $Drive dans scripts\env.ps1)
set "HALO_EXE=G:\src\chromium\src\out\Halo\chrome.exe"
if not exist "%HALO_EXE%" (
  echo Halo n'est pas encore compile. Lance d'abord scripts\03-compiler.ps1
  pause
  exit /b 1
)

rem Pas de cles d'API Google pour la synchro Chrome : on masque juste le bandeau d'avertissement.
rem (La connexion aux SITES Google - Gmail, YouTube... - n'en a pas besoin.)
set GOOGLE_API_KEY=no
set GOOGLE_DEFAULT_CLIENT_ID=no
set GOOGLE_DEFAULT_CLIENT_SECRET=no

start "" "%HALO_EXE%" %*
