@echo off
rem Starts the Sicaya test rig and opens the console in the default browser. Close this window or press Ctrl+C to stop.
cd /d "%~dp0.."
node rig\server.mjs --open
pause
