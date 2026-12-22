#!/usr/bin/env bash
# Compila el núcleo para el navegador en src/nucleo. Se guarda en git porque Vercel no tiene Rust.
# Hacen falta clang, el destino wasm32-unknown-unknown y wasm-bindgen-cli de la versión de Cargo.lock.
set -euo pipefail
cd "$(dirname "$0")/.."
CARGO_TARGET_DIR=target/w cargo build --locked --profile web --target wasm32-unknown-unknown -p sm-web
wasm-bindgen --target web --out-dir src/nucleo target/w/wasm32-unknown-unknown/web/sm_web.wasm
scripts/huella.sh > src/nucleo/huella.txt
