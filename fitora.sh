#!/usr/bin/env bash
# FITORA — один общий скрипт для всех действий.
#
#   ./fitora.sh            установка (если нужно) → словарь RU/UZ → сборка → запуск сервера (порт 8080)
#   ./fitora.sh dev        режим разработки (Vite + /api), http://localhost:5173
#   ./fitora.sh build      только установка + словарь + сборка в dist/
#   ./fitora.sh start      запуск уже собранного dist/ (без пересборки)
#   ./fitora.sh check      проверки: Node, переводы, геометрия, сборка
#   ./fitora.sh i18n       пересобрать словарь из scripts/dict/*.txt и показать недостающие ключи
#   ./fitora.sh human      скачать MakeHuman (CC0) и пересобрать 3D-тела public/models/*.glb
#   ./fitora.sh clean      удалить dist/ и кэш Vite
#   ./fitora.sh help       эта справка
#
# Переменные (необязательно, можно в .env): ANTHROPIC_API_KEY — только для ИИ-чата, PORT — порт сервера.
set -euo pipefail
cd "$(dirname "$0")"

say()  { printf '\033[1;35m▸ %s\033[0m\n' "$*"; }
fail() { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

need_node() {
  command -v node >/dev/null || fail "Нужен Node.js 18+ (https://nodejs.org)"
  local major; major=$(node -p 'process.versions.node.split(".")[0]')
  [ "$major" -ge 18 ] || fail "Нужен Node.js 18+, сейчас $(node -v)"
}

install() {
  need_node
  if [ ! -d node_modules ] || [ package.json -nt node_modules ]; then
    say "Установка зависимостей"
    if [ -f package-lock.json ]; then npm ci || npm install; else npm install; fi
    touch node_modules
  fi
  if [ ! -f .env ] && [ -f .env.example ]; then
    cp .env.example .env
    say "Создан .env из .env.example (ANTHROPIC_API_KEY нужен только для ИИ-чата)"
  fi
}

i18n() {
  command -v python3 >/dev/null || fail "Нужен python3 для сборки словаря"
  say "Словарь RU/UZ"
  python3 scripts/build-dict.py
  node scripts/i18n-keys.mjs list
}

build() { install; i18n; say "Сборка"; npm run build; }

start() {
  [ -d dist ] || build
  set -a; [ -f .env ] && . ./.env; set +a
  say "Сервер: http://localhost:${PORT:-8080}"
  exec npm start
}

check() {
  install
  i18n
  say "Проверка геометрии одежды и обуви"
  npm run test:geometry 2>&1 | tee /tmp/fitora-geometry.log | tail -3
  if grep -qiE 'nan|threw|exception' /tmp/fitora-geometry.log; then fail "Геометрия: NaN или исключения (см. /tmp/fitora-geometry.log)"; fi
  say "Сборка"
  npm run build >/dev/null
  say "Все проверки пройдены"
}

human() {
  install
  command -v git >/dev/null || fail "Нужен git"
  bash scripts/human/fetch-assets.sh
  node scripts/human/build-human.mjs .makehuman/makehuman/data
}

case "${1:-all}" in
  all)   build; start ;;
  dev)   install; i18n; set -a; [ -f .env ] && . ./.env; set +a; exec npm run dev ;;
  build) build ;;
  start) install; start ;;
  check) check ;;
  i18n)  install; i18n ;;
  human) human ;;
  clean) rm -rf dist node_modules/.vite; say "Очищено" ;;
  help|-h|--help) sed -n '2,14p' "$0" | sed 's/^# \{0,1\}//' ;;
  *) fail "Неизвестная команда: $1 (./fitora.sh help)" ;;
esac
