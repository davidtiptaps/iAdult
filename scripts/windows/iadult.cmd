@echo off
rem iAdult command line:  iadult backup | restore <folder> [--replace] | doctor | reset-setup | reset-owner
rem Needs "pnpm build" first. Uses APP_ENV / DATA_DIR from your environment or .env.
node "%~dp0..\..\apps\server\dist\cli.js" %*
