#!/usr/bin/env bash
# BODYCAM: запушить распакованную папку в ваш GitHub-репозиторий (Termux).
# Запускать ИЗ распакованной папки: bash termux-push.sh
set -e
command -v git >/dev/null 2>&1 || pkg install -y git
git config --global user.name  >/dev/null 2>&1 || git config --global user.name  "Player"
git config --global user.email >/dev/null 2>&1 || git config --global user.email "player@local"
echo "Создайте ПУСТОЙ репозиторий на GitHub (без README)."
read -rp "URL репозитория (https://github.com/USER/REPO.git): " REPO
[ -n "$REPO" ] || { echo "Пустой URL — выход."; exit 1; }
git init -b main 2>/dev/null || { git init && git branch -M main; }
git add -A
git commit -m "BODYCAM FPS + CI APK" || true
git remote remove origin 2>/dev/null || true
git remote add origin "$REPO"
echo "Если спросит пароль — вставьте Personal Access Token (scope repo)."
git push -u origin main
echo ""
echo "✔ Готово! Откройте вкладку Actions → Build APK → Artifacts → BODYCAM-APK"
