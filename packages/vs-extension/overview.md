# Quantum DSL (QTN) Language Support

Syntax highlighting and Language Server support for [Photon Quantum 3](https://doc.photonengine.com/quantum/current/quantum-intro) DSL (`.qtn`) files in Visual Studio 2022, including autocomplete, go-to-definition, hover information, and symbols.

`.qtn` is the data-definition language for Quantum's deterministic ECS — it declares components, structs, events, signals, inputs and globals that the Quantum code generator turns into C#.

<!-- release-notes:start -->
## [1.1.34] - 2026-11-29

### Added

- Photon Quantum 3.1 QTN support for `table component`, type and field access modifiers, and `signal struct` parameters.
- Parsing and highlighting for `#ifdef`, `#ifndef`, `#else`, and `#endif`, including nested and inline directives.
- Completion and hover for `GameTimer`, `CharacterJoint3D`, and `EntityGroup`, plus `CodeGen` and `UnityNavMeshArea` attributes.
- Completion for `#pragma module` and support for sized component imports and `import table component` declarations.
- A shared QTN icon for the VSCode, Rider, and Visual Studio marketplaces.

### Fixed

- Preserve the next declaration when an incomplete `#pragma` or QTN declaration is edited.
- Keep field names, parameter types, definition links, and symbols intact when using Quantum 3.1 syntax.
- Preserve older user-defined types and fields named `public`, `internal`, `private`, or `table`.
- Keep open editor contents authoritative during workspace scans and file changes. Preserve declarations and fields split across files.

### Changed

- Release notes now accompany all three IDE packages and marketplace descriptions.

### Compatibility notes

- Conditional branches are both indexed. The extension does not receive Unity build symbols and does not select the active branch.
- Quantum CodeGen remains responsible for compiler diagnostics and generated C# code. This update does not migrate your game project.
- Ordinary signals with `ref` parameters still have a known parsing limitation. Track [the ref parameter issue](https://github.com/shlifedev/photon-quantum-qtn-lsp/issues/29).
- VSCode 1.82+, Rider 2024.3+, and Visual Studio 2022 remain supported. Rider and Visual Studio include a private Node.js runtime.

See the [Quantum 3.1 compatibility report](https://github.com/shlifedev/photon-quantum-qtn-lsp/blob/main/docs/QUANTUM_3_1_COMPATIBILITY.md) for examples and scope.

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
