# Changelog

Changes apply to VSCode, JetBrains Rider, and Visual Studio 2022 unless an IDE is named.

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
