#!/usr/bin/env bash

set -euo pipefail

if ! command -v mise >/dev/null; then
  curl -fsSL https://mise.run | sh
  export PATH="$HOME/.local/bin:$PATH"
fi

cd "$(dirname "$0")/.."
mise trust

mise install

mise exec -- bun add -g @swmansion/argent

mise exec -- pnpm install

cat <<'MSG'

Done. Two things left:
  - Activate mise in your shell (https://mise.jdx.dev/getting-started.html#activate-mise), then open a new terminal.
  - Restart your editor or agent so it picks up the `argent` command.
MSG
