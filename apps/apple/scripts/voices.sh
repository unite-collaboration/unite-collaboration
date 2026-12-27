#!/usr/bin/env bash
# Fetches people who read aloud, to test with them what the app understands: apps/apple/scripts/voices.sh <folder>
# LibriSpeech and FLEURS, both CC BY 4.0. They are not part of the repository.
set -euo pipefail
folder="${1:?Where to?}"
mkdir -p "$folder/german"
fetch() { curl --silent --show-error --fail --location --retry 8 --retry-delay 5 --retry-all-errors "$1"; }
[ -d "$folder/LibriSpeech/dev-clean-2" ] ||
  fetch https://www.openslr.org/resources/31/dev-clean-2.tar.gz | tar -xz -C "$folder"
[ -f "$folder/german/dev.tsv" ] || {
  source=https://huggingface.co/datasets/google/fleurs/resolve/main/data/de_de
  # The first ones are enough, so that tar may stop early.
  fetch "$source/audio/dev.tar.gz" | tar -xz -C "$folder/german"
  fetch "$source/dev.tsv" >"$folder/german/dev.tsv"
}
