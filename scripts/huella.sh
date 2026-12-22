#!/usr/bin/env bash
# Huella de todo lo que entra en el núcleo compilado. La comprobación automática avisa si src/nucleo se quedó viejo.
cd "$(dirname "$0")/.." && find crates/core/src crates/core/migrations crates/core/Cargo.toml crates/web contenido -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum | cut -c1-64
