@echo off
cd /d C:\Users\Alper\Desktop\fantasy-draft-board

:: Sunucuyu başlat
start cmd /k "npm run dev"

:: Tarayıcıyı aç
start http://localhost:5173
