# Changelog

Changes apply to VSCode, JetBrains Rider, and Visual Studio 2022 unless an IDE is named.

## [1.1.36] - 2026-12-25

### Fixed

- Read `ref` parameters in ordinary signals, such as `signal OnDamage(ref FP damage);`, with the correct parameter name and type. Hover, go to definition, symbols, and type colors now work for these parameters, and later parameters are no longer lost.
- Highlight `ref` as a modifier in signal parameters.

### Compatibility notes

- Quantum 3.1 `signal struct` declarations do not accept `ref` parameters. The editor keeps their names and types, while Quantum CodeGen remains responsible for reporting the error.
- VSCode 1.82+, Rider 2024.3+, and Visual Studio 2022 remain supported. Rider and Visual Studio include a private Node.js runtime.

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

## Earlier releases

Earlier release history is available in [GitHub Releases](https://github.com/shlifedev/photon-quantum-qtn-lsp/releases).
