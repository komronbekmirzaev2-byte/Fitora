#!/usr/bin/env bash
# Downloads the MakeHuman base mesh, rig and targets (CC0 1.0) needed by build-human.mjs into ./.makehuman
# Usage: bash scripts/human/fetch-assets.sh && node scripts/human/build-human.mjs .makehuman/makehuman/data
set -euo pipefail
DIR=.makehuman
if [ ! -d "$DIR" ]; then
  git clone --depth 1 --filter=blob:none --sparse https://github.com/makehumancommunity/makehuman.git "$DIR"
fi
cd "$DIR"
git sparse-checkout set makehuman/data/3dobjs makehuman/data/rigs makehuman/data/targets
git lfs pull 2>/dev/null || true
echo "MakeHuman data ready in $DIR/makehuman/data"
