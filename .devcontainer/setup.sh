#!/usr/bin/env bash
# [CI-LINUX-CLOUD] Installs what this repository's Linux checks need and runs none of them. The Claude cloud
# environment (CLOUD-SETUP.md) and the SessionStart hook in .claude/settings.json run it on Ubuntu 24.04. Finished
# work is skipped, so it is safe to run again. The dev container's image already holds the tools.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
export DEBIAN_FRONTEND=noninteractive

as_root() { if [ "$(id -u)" = 0 ]; then "$@"; else sudo --preserve-env=DEBIAN_FRONTEND,HTTPS_PROXY,HTTP_PROXY,https_proxy,http_proxy "$@"; fi; }
fetch() { curl -fsSL --retry 3 --connect-timeout 20 "$@"; }
ENV_PROFILE=/etc/profile.d/osprey-env.sh
init_shell_env() {
  local rc hook="[ -f $ENV_PROFILE ] && . $ENV_PROFILE"
  [ -f "$ENV_PROFILE" ] || printf '#!/usr/bin/env bash\n' | as_root tee "$ENV_PROFILE" >/dev/null
  as_root chmod 0644 "$ENV_PROFILE"
  for rc in "$HOME/.bashrc" "$HOME/.profile"; do
    if [ ! -f "$rc" ]; then
      printf '%s\n' "$hook" > "$rc"
    elif ! grep -Fqx "$hook" "$rc"; then
      { printf '%s\n' "$hook"; cat "$rc"; } > "$rc.tmp" && mv "$rc.tmp" "$rc"
    fi
  done
  grep -Eq '^BASH_ENV=' /etc/environment 2>/dev/null ||
    printf 'BASH_ENV=%s\n' "$ENV_PROFILE" | as_root tee -a /etc/environment >/dev/null
}
# A variable for this script, Claude's cloud (CLAUDE_ENV_FILE), and Antigravity's cloud shells.
session_env() {
  local line
  export "$1=$2"
  [ -z "${CLAUDE_ENV_FILE:-}" ] || printf 'export %s=%q\n' "$1" "$2" >> "$CLAUDE_ENV_FILE"
  init_shell_env
  line=$(printf 'export %s=%q' "$1" "$2")
  grep -Fqx "$line" "$ENV_PROFILE" || printf '%s\n' "$line" | as_root tee -a "$ENV_PROFILE" >/dev/null
  if [ -n "$2" ] && ! grep -Fqx "$1=$2" /etc/environment 2>/dev/null; then
    as_root sed -i "/^$1=/d" /etc/environment 2>/dev/null || true
    printf '%s=%s\n' "$1" "$2" | as_root tee -a /etc/environment >/dev/null
  fi
}
session_path() {
  local dir=$1 line
  export PATH="$dir:$PATH"
  [ -z "${CLAUDE_ENV_FILE:-}" ] || printf 'export PATH=%q:"%s"\n' "$dir" "\$PATH" >> "$CLAUDE_ENV_FILE"
  init_shell_env
  line=$(printf 'export PATH=%q:"%s"' "$dir" "\$PATH")
  grep -Fqx "$line" "$ENV_PROFILE" || printf '%s\n' "$line" | as_root tee -a "$ENV_PROFILE" >/dev/null
}

apt_packages() {
  local package missing=()
  for package in "$@"; do dpkg -s "$package" >/dev/null 2>&1 || missing+=("$package"); done
  [ "${#missing[@]}" -gt 0 ] || return 0
  as_root apt-get update -qq
  as_root apt-get install -y -qq --no-install-recommends "${missing[@]}" >/dev/null
}

# osprey-pkg connects straight to the registry, but a cloud machine reaches the internet only through HTTPS_PROXY
# (Nimblesite/osprey#852). While "$@" runs, the registry's name points here and socat passes its connections on
# through the proxy. Fetched packages stay in the store, so nothing needs this afterwards.
with_registry() {
  local proxy=${HTTPS_PROXY:-${https_proxy:-}} registry=packages-api.ospreylang.dev auth='' hosts status=0 child=''
  if [ -z "$proxy" ] || curl --noproxy '*' -s -o /dev/null -m 5 "https://$registry/v1/packages"; then "$@"; return; fi
  apt_packages socat procps
  proxy=${proxy#*://} proxy=${proxy%%/*}
  case "$proxy" in *@*) auth=,proxyauth=${proxy%@*} proxy=${proxy##*@} ;; esac
  hosts=$(cat /etc/hosts)
  # Trap INT/TERM while waiting on the child so /etc/hosts is restored even when stopped partway.
  restore_hosts() { [ -z "$child" ] || { kill "$child" 2>/dev/null || true; wait "$child" 2>/dev/null || true; }; as_root pkill -f "^socat TCP-LISTEN:443,bind=127.0.0.1" || true; printf '%s\n' "$hosts" | as_root tee /etc/hosts >/dev/null; }
  trap restore_hosts EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
  printf '%s\n127.0.0.1 %s\n' "$hosts" "$registry" | as_root tee /etc/hosts >/dev/null
  as_root socat TCP-LISTEN:443,bind=127.0.0.1,reuseaddr,fork "PROXY:${proxy%:*}:$registry:443,proxyport=${proxy##*:}$auth" &
  sleep 1
  "$@" & child=$!
  wait "$child" || status=$?
  child=''; restore_hosts; trap - EXIT INT TERM
  return "$status"
}

# CI's Node major. The cloud machine keeps it beside its default one.
node_24() {
  local version=24.24.0 home=/opt/node24 scratch
  [ -x "$home/bin/node" ] || [ "$(node --version 2>/dev/null | cut -d. -f1)" != v24 ] || return 0
  if [ ! -x "$home/bin/node" ]; then
    scratch=$(mktemp -d)
    fetch -o "$scratch/node.tar.xz" "https://nodejs.org/dist/v$version/node-v$version-linux-x64.tar.xz"
    echo "e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17  $scratch/node.tar.xz" | sha256sum --check --quiet
    as_root mkdir -p "$home"
    as_root tar -xJf "$scratch/node.tar.xz" -C "$home" --strip-components=1 --no-same-owner
    rm -rf "$scratch"
  fi
  session_path "$home/bin"
}

# The linters run through uvx.
uv_tool() {
  local version=0.11.3 name=uv-x86_64-unknown-linux-gnu scratch
  ! command -v uvx >/dev/null || return 0
  scratch=$(mktemp -d)
  fetch -o "$scratch/uv.tar.gz" "https://github.com/astral-sh/uv/releases/download/$version/$name.tar.gz"
  echo "c0f3236f146e55472663cfbcc9be3042a9f1092275bbe3fe2a56a6cbfd3da5ce  $scratch/uv.tar.gz" | sha256sum --check --quiet
  as_root tar -xzf "$scratch/uv.tar.gz" -C /usr/local/bin --strip-components=1 --no-same-owner
  rm -rf "$scratch"
}

# The AST generator is linted with clippy.
rust() {
  local version=1.100.1 rustup=1.29.4 init
  if ! command -v rustup >/dev/null && [ ! -x "${CARGO_HOME:-$HOME/.cargo}/bin/rustup" ]; then
    # The installer runs only under its own name.
    init=$(mktemp -d)/rustup-init
    fetch -o "$init" "https://static.rust-lang.org/rustup/archive/$rustup/x86_64-unknown-linux-gnu/rustup-init"
    echo "dd881cd289f588cae10e098b675fe77e2dc66cba7246a2ef2381f33a0f363c13  $init" | sha256sum --check --quiet
    chmod +x "$init"
    "$init" -y --no-modify-path --profile minimal --default-toolchain none
    rm -r "$(dirname "$init")"
  fi
  command -v rustup >/dev/null || session_path "${CARGO_HOME:-$HOME/.cargo}/bin"
  grep -q "^$version-" <<<"$(rustup toolchain list)" ||
    rustup toolchain install "$version" --profile minimal --component clippy,rustfmt --no-self-update
  # The cloud machine's own default is older.
  rustup default "$version"
  session_env CARGO_HOME "${CARGO_HOME:-$HOME/.cargo}"
  session_env RUSTUP_HOME "${RUSTUP_HOME:-$HOME/.rustup}"
  session_path "${CARGO_HOME:-$HOME/.cargo}/bin"
}

# A cloud machine's edited configuration files stay as they are: a package that would ask about one stops the setup.
printf 'force-confdef\nforce-confold\n' | as_root tee /etc/dpkg/dpkg.cfg.d/keep-configuration >/dev/null

apt_packages clang llvm libssl-dev libsqlite3-dev pkg-config git-lfs zstd
node_24
rust

# The rest is independent: run it side by side, and fail when any part fails.
pids=()
stop_jobs() { [ "${#pids[@]}" -eq 0 ] || { kill "${pids[@]}" 2>/dev/null || true; wait "${pids[@]}" 2>/dev/null || true; }; }
trap 'stop_jobs; exit 130' INT
trap 'stop_jobs; exit 143' TERM
uv_tool & pids+=($!)
scripts/lean-tool.sh >/dev/null & pids+=($!)
with_registry make setup & pids+=($!)
for pid in "${pids[@]}"; do wait "$pid"; done
