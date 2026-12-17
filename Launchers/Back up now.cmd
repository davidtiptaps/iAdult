@echo off
rem Double-click to take a backup of iAdult right now (safe while the server is running).
title iAdult backup
call "%~dp0..\scripts\windows\iadult.cmd" backup
echo.
echo Backups are saved in the "backups" folder inside your iAdult data folder.
pause
