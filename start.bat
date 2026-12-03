@echo off
chcp 65001 >nul
cd /d "%~dp0"
title HongBodyLab Anatomy
echo 3D 해부학 앱을 시작합니다... (이 창을 닫으면 앱이 종료됩니다)
python serve.py
pause
