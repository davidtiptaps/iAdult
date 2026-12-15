@echo off
rem Double-click to let your iPhone reach iAdult over Tailscale (tailnet only, never the internet).
rem Run "Start iAdult Server" first and leave its window open.
title Publish iAdult to your phone
echo.
echo Publishing iAdult to your Tailscale network...
tailscale serve --bg 8787
echo.
tailscale serve status
echo.
echo If you see "Funnel on" above, close this window and tell Claude.
echo Otherwise open https://tiptap.tail5b0c9d.ts.net in Safari on your iPhone.
echo To stop publishing later, double-click "Stop publishing to phone".
echo.
pause
