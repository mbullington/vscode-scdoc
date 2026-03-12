# vscode-scdoc

Syntax highlighting and live preview for Drew DeVault's [`scdoc`](https://git.sr.ht/~sircmpwn/scdoc) format.

## Features
- `scdoc` language mode
- TextMate syntax highlighting
- `scdoc: Open Preview` command
- Dependency-free preview rendering implemented in TypeScript

## Development

### Install
```bash
npm install
```

### Build
```bash
npm run build
```

### Test
```bash
npm test
```

### Package a VSIX
```bash
npm run package
```

## Notes
- To avoid conflicts with SuperCollider tooling, this extension only auto-associates files like `*.1.scd`, `*.2.scd`, etc.
- For ambiguous `.scd` files, use **Change Language Mode** and select `scdoc`.
- The packaged extension is built from `src/` into `dist/` at publish/package time; `dist/` should not be committed.
