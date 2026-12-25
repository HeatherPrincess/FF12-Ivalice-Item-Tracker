#!/bin/sh
# Rebuilds app/data and app/web/img from the game. Only needed after a game or Randomizer update.
# usage: tools/build.sh <game folder> <Randomizer "data" folder> <game area scripts> <Randomizer area scripts> [HQ Preview Icons folder]
# The data in the app comes from the Open World Randomizer 0.8.2.69; tools/rules.py turns its rules into the app's.
# The two script folders are made by tools/extract_areas.py. The game itself is only read.
set -e
cd "$(dirname "$0")/.."
export PYTHONIOENCODING=utf-8
python tools/build_data.py "$1" "$2" "$3" "$4" app "$5"
