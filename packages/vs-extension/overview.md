# Quantum DSL (QTN) Language Support

Syntax highlighting and Language Server support for [Photon Quantum 3](https://doc.photonengine.com/quantum/current/quantum-intro) DSL (`.qtn`) files in Visual Studio 2022, including autocomplete, go-to-definition, hover information, and symbols.

`.qtn` is the data-definition language for Quantum's deterministic ECS — it declares components, structs, events, signals, inputs and globals that the Quantum code generator turns into C#.

<!-- release-notes:start -->
## [1.1.36] - 2026-12-25

### Fixed

- Read `ref` parameters in ordinary signals, such as `signal OnDamage(ref FP damage);`, with the correct parameter name and type. Hover, go to definition, symbols, and type colors now work for these parameters, and later parameters are no longer lost.
- Highlight `ref` as a modifier in signal parameters.

### Compatibility notes

- Quantum 3.1 `signal struct` declarations do not accept `ref` parameters. The editor keeps their names and types, while Quantum CodeGen remains responsible for reporting the error.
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
