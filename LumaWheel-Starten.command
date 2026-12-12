#!/bin/zsh

# In den Projektordner wechseln (relativ zum Speicherort dieser Datei)
cd "$(dirname "$0")" || exit 1

# Typische macOS-Pfade für Homebrew / Node sicherstellen
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

PORT=5173
URL="http://localhost:${PORT}"

if lsof -ti:${PORT} >/dev/null 2>&1; then
  echo "LumaWheel läuft bereits auf ${URL} – öffne im Standardbrowser ..."
  open "${URL}"
  exit 0
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "Fehler: npm wurde nicht gefunden. Bitte Node.js installieren und erneut versuchen."
  exit 1
fi

echo "Starte LumaWheel auf ${URL} ..."
echo "Zum Beenden einfach Ctrl + C drücken oder dieses Terminal-Fenster schliessen."

(sleep 1.5 && open "${URL}") &
npm run dev -- --port ${PORT}
