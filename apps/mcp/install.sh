#!/usr/bin/env bash
set -euo pipefail

repo=nexckycort/trimo
version_pattern='(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)'

die() {
  printf 'error: %s\n' "$*" >&2
  exit 1
}

latest_tag() {
  local page=1 response tags tag
  while :; do
    response=$(curl -fsSL --retry 3 "https://api.github.com/repos/$repo/releases?per_page=100&page=$page") ||
      die 'Could not list GitHub releases. Set TRIMO_MCP_VERSION to install a known version.'
    tags=$(sed -nE 's/^[[:space:]]*"tag_name": "([^"]+)",?$/\1/p' <<< "$response")
    while IFS= read -r tag; do
      if [[ $tag =~ ^mcp-v${version_pattern}$ ]]; then
        printf '%s\n' "$tag"
        return
      fi
    done <<< "$tags"
    [[ -n $tags ]] || die 'No Trimo MCP release has been published yet.'
    page=$((page + 1))
  done
}

main() {
  local os arch
  case $(uname -s) in
    Linux) os=linux ;;
    Darwin) os=darwin ;;
    *) die "Unsupported OS: $(uname -s). This installer supports Linux and macOS. Windows users can download the .exe from the release." ;;
  esac
  case $(uname -m) in
    x86_64 | amd64) arch=x64 ;;
    aarch64 | arm64) arch=arm64 ;;
    *) die "Unsupported architecture: $(uname -m). Trimo MCP supports x64 and arm64 on $os." ;;
  esac

  local checksum
  if command -v sha256sum >/dev/null 2>&1; then
    checksum=(sha256sum)
  elif command -v shasum >/dev/null 2>&1; then
    checksum=(shasum -a 256)
  else
    die 'Install sha256sum or shasum to verify the binary.'
  fi

  local tag=${TRIMO_MCP_VERSION:-}
  if [[ -z $tag ]]; then
    tag=$(latest_tag)
  fi
  tag=mcp-v${tag#mcp-v}
  [[ $tag =~ ^mcp-v${version_pattern}$ ]] || die 'TRIMO_MCP_VERSION must be X.Y.Z or mcp-vX.Y.Z.'

  local asset=trimo-mcp-$os-$arch
  local base=https://github.com/$repo/releases/download/$tag
  local dir=$HOME/.local/bin
  mkdir -p -- "$dir"
  temp_dir=$(mktemp -d "$dir/.trimo-mcp.XXXXXXXX")
  trap 'rm -rf -- "$temp_dir"' EXIT

  printf 'Downloading %s (%s/%s)\n' "$tag" "$os" "$arch"
  curl -fsSL --retry 3 -o "$temp_dir/checksums.txt" "$base/checksums.txt" || die "Could not download checksums for $tag. Check that the release is published."
  local expected actual
  expected=$(awk -v asset="$asset" '$2 == asset { print $1 }' "$temp_dir/checksums.txt")
  [[ $expected =~ ^[0-9a-f]{64}$ ]] || die "Missing or invalid SHA-256 checksum for $asset."
  curl -fsSL --retry 3 -o "$temp_dir/$asset" "$base/$asset" || die "Could not download $asset from $tag."
  actual=$("${checksum[@]}" < "$temp_dir/$asset")
  [[ ${actual%% *} == "$expected" ]] || die "SHA-256 checksum mismatch for $asset."

  [[ ! -d $dir/trimo-mcp ]] || die "Installation path is a directory: $dir/trimo-mcp"
  chmod 0755 "$temp_dir/$asset"
  mv -f -- "$temp_dir/$asset" "$dir/trimo-mcp"
  printf 'Installed %s/trimo-mcp\n' "$dir"
  if [[ ! -e $dir/trimo && ! -L $dir/trimo ]]; then
    ln -s trimo-mcp "$dir/trimo"
  fi
  if [[ -L $dir/trimo && $(readlink "$dir/trimo") == trimo-mcp ]]; then
    printf 'Installed %s/trimo\n' "$dir"
  else
    printf 'Using trimo-mcp because %s/trimo already exists.\n' "$dir" >&2
  fi
  case ":$PATH:" in
    *":$dir:"*) ;;
    *) printf '%s is outside PATH. Add it in your shell or run %q directly.\n' "$dir" "$dir/trimo-mcp" ;;
  esac
}

main "$@"
