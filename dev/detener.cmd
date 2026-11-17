@echo off
REM EntradasYa (solo desarrollo): detener todos los servicios. Se puede abrir con doble clic.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0entradasya-dev.ps1" detener
pause
