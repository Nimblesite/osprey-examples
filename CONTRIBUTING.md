# Contributing

🐛 Every change starts with a [GitHub issue](https://github.com/Nimblesite/osprey-examples/issues). A compiler or runtime bug belongs on [osprey](https://github.com/Nimblesite/osprey/issues).

🏆 The most welcome contribution is an example that teaches something none of these do, with its checks. Follow the [add-example skill](.agents/skills/add-example/SKILL.md).

A pull request merges only when the required `CI` check is green: lint, then every example's checks on Linux and macOS. Run `make ci` first. Agents follow [AGENTS.md](AGENTS.md) and [.agents/rules](.agents/rules/).
