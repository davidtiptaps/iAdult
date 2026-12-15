@echo off
title Stop publishing iAdult
tailscale serve reset
echo.
tailscale serve status
echo.
echo iAdult is no longer reachable from your phone.
pause
