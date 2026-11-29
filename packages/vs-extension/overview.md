# Quantum DSL (QTN) Language Support

Syntax highlighting and Language Server support for [Photon Quantum 3](https://doc.photonengine.com/quantum/current/quantum-intro) DSL (`.qtn`) files in Visual Studio 2022, including autocomplete, go-to-definition, hover information, and symbols.

`.qtn` is the data-definition language for Quantum's deterministic ECS — it declares components, structs, events, signals, inputs and globals that the Quantum code generator turns into C#.

<!-- release-notes:start -->
## [1.1.35] - 2026-11-29

### Fixed

- Keep fields from matching partial declarations when another declaration uses the same name with a different kind. Results no longer depend on file indexing order.
- Preserve unfinished numeric values while editing without showing `NaN` in symbols and type descriptions, and retain the following declaration.
- Resolve hover and definition links consistently for event parents and type references, including escaped names and the end of a name. Field names that match a type no longer navigate to that unrelated type.
- Restrict input-only completion suggestions to input blocks, and describe signal arguments as parameters in hover text.

### Changed

- Keep VSCode and Visual Studio bracket, comment, and folding settings in one shared source. Package checks now reject stale or missing copies.
- Use the same full verification command for local and Docker builds, and check the exact VSCode and Rider archives produced by the combined Docker build.

### Compatibility notes

- Conditional branches are both indexed; Unity build symbols do not select an active branch. Quantum CodeGen remains responsible for compiler diagnostics and generated C# code.
- Ordinary signals with `ref` parameters retain the known [parsing limitation](https://github.com/shlifedev/photon-quantum-qtn-lsp/issues/29).
- VSCode 1.82+, Rider 2024.3+, and Visual Studio 2022 remain supported. Rider and Visual Studio include a private Node.js runtime.

[Full changelog](https://github.com/shlifedev/photon-quantum-qtn-lsp/blob/main/CHANGELOG.md)
<!-- release-notes:end -->

## Features

- **Syntax highlighting** — TextMate grammar covering declarations, modifiers, built-in Quantum types (`FP`, `FPVector2`, `EntityRef`, …), collections, attributes, literals and comments.
- **Language Server features** — autocomplete, hover information, go-to-definition, and symbols across your `.qtn` files.
- **Document & workspace symbols** — navigate types and members quickly.

## Requirements

- Visual Studio 2022 (17.0+)
- The extension bundles its Language Server and a private Node.js runtime. No separate Node.js installation or PATH setup is required, even for Unity/C# projects. No runtime download occurs at startup.

The VSIX is larger because it includes the runtime. If IntelliSense cannot start, syntax highlighting remains available; check **Output → QTN Language Server** for details and update/reinstall the extension.

## Links

- Source & issues: https://github.com/shlifedev/photon-quantum-qtn-lsp
- Quantum DSL reference: https://doc.photonengine.com/quantum/current/manual/quantum-dsl

Also available for VSCode and JetBrains Rider.

## License

MIT
