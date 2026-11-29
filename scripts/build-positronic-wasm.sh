#!/usr/bin/env bash
set -euo pipefail
mkdir -p public/core
em++ src/character/positronic/PositronicKernel.cpp \
  -O3 -std=c++17 \
  -s WASM=1 -s MODULARIZE=1 -s EXPORT_ES6=1 \
  -s EXPORT_NAME=createPositronicModule \
  -s ENVIRONMENT=web,worker -s ALLOW_MEMORY_GROWTH=1 \
  -s EXPORTED_FUNCTIONS='["_positronic_movement_delta_x","_positronic_movement_delta_z"]' \
  -o public/core/positronicKernel.js
