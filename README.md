# vscode-scdoc

Syntax highlighting and live preview for Drew DeVault's `scdoc` format.

## Features
- `scdoc` language mode
- TextMate syntax highlighting
- `scdoc: Open Preview` command
- Preview rendered through `scdoc` and then `mandoc`/`groff` when available

## Notes
- To avoid conflicts with SuperCollider tooling, this extension only auto-associates files like `*.1.scd`, `*.2.scd`, etc.
- For ambiguous `.scd` files, use “Change Language Mode” and select `scdoc`.
