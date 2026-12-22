# Osprey Examples development container

This repository shares one Linux development image `ghcr.io/nimblesite/osprey-devcontainer:amd64`, built from the `shared` stage of [Nimblesite/osprey/.devcontainer/Dockerfile](https://github.com/Nimblesite/osprey/blob/main/.devcontainer/Dockerfile) and shared across `osprey`, `osprey-packages`, `osprey-native`, `osprey-examples`, and `perception`. Nothing is installed after the container starts.

## Open it

With Docker, VS Code, and the Dev Containers extension installed, open the repository and select **Dev Containers: Reopen in Container**. Give the Docker VM at least 4 CPUs, 12 GB of memory, and 64 GB of disk.

The checkout is mounted at `/workspace` as user `vscode`. Build artifacts (`target/`) live in a Docker volume so container and host builds never mix. The container runs `linux/amd64` to match GitHub Actions and the released `linux-x64` Osprey compiler, `osprey-pkg`, and Lean archives.

## Run CI checks

```sh
make ci
make lint
make test
```

## Change a tool

All shared Linux tools live in `Nimblesite/osprey`'s `scripts/ci/install-tools.sh` and `.devcontainer/Dockerfile` (`shared` stage). Remove `osprey-examples-*` Docker volumes to reset cached build outputs.
