@echo off
REM EntradasYa (solo desarrollo): iniciar todos los servicios. Se puede abrir con doble clic.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0entradasya-dev.ps1" iniciar
pause
