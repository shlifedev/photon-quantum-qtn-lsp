# 릴리스와 변경 기록

## 변경 내역 준비

1. 루트 `CHANGELOG.md` 맨 위에 `## [X.Y.Z] - YYYY-MM-DD` 형식으로 새 버전 항목을 추가한다. 버전은 기존 Git 태그와 마켓에 업로드한 버전보다 높게 정한다.
2. 사용자가 달라진 동작을 이해하도록 기능, 수정 사항, 호환성 제한을 기록한다. 특정 IDE에만 해당하면 IDE 이름을 적는다.
3. `npm run sync-release-notes`를 실행한다.
4. `npm run check:release-notes`와 `npm run verify -- --profile package`를 실행한다. Rider와 Visual Studio 빌드 입력이 바뀌면 해당 패키지도 검증한다.
5. `CHANGELOG.md`, 생성된 문서·메타데이터, 구현을 함께 커밋하고 푸시한다.

기존 항목은 이력으로 보존한다. 코드 블록이나 링크에는 공개된 정보만 넣는다. 링크는 세 마켓에서 작동하도록 절대 HTTPS 주소를 사용한다.

## 사용자에게 표시되는 위치

| 위치 | 원본에서 생성되는 내용 |
| --- | --- |
| VSCode 확장 Changelog | `packages/vscode-extension/CHANGELOG.md` 전체 이력 |
| VSCode Marketplace 설명 | README의 최신 변경 내역 영역 |
| Rider Marketplace와 IDE 플러그인 변경 사항 | `plugin.xml`의 HTML `change-notes` |
| Visual Studio Marketplace 설명 | `overview.md`의 최신 변경 내역 영역 |
| Visual Studio 확장 Release notes | VSIX manifest의 해당 버전 CHANGELOG 링크 |
| GitHub Release | 최신 CHANGELOG 항목과 패키지 다운로드 |

`npm test`는 생성 내용이 원본과 다르면 실패한다. VSCode 패키징도 같은 검사를 수행한다.

## 배포 상태 확인과 재시도

`main` 푸시는 Release workflow를 실행한다. workflow는 CHANGELOG 버전을 해당 커밋의 Git 태그로 먼저 예약한다. 태그는 배포 시도를 식별하며 마켓 게시 완료를 뜻하지 않는다.

1. Actions에서 테스트, 세 IDE 빌드, 패키지 실행 검증, 마켓 게시 결과를 각각 확인한다.
2. 일부 마켓만 성공하면 같은 실행의 **Re-run failed jobs**를 사용한다. JetBrains는 같은 버전의 재업로드를 거부하므로 성공한 업로드 작업을 다시 실행하지 않는다.
3. 코드나 변경 내역을 수정해 다시 푸시할 때는 새 버전 항목을 추가한다. 이전 버전의 태그를 옮기거나 다른 패키지로 덮어쓰지 않는다.
4. JetBrains 업로드 성공 후에는 공개 목록 반영 여부와 심사 상태를 별도로 확인한다.

GitHub Release와 각 Marketplace의 게시 상태가 다를 수 있다. 보고할 때는 실제 성공한 위치와 심사 대기·실패한 위치를 구분한다.

## 참고

- [VSCode publishing](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)
- [JetBrains plugin change-notes](https://plugins.jetbrains.com/docs/intellij/plugin-configuration-file.html#idea-plugin__change-notes)
- [Visual Studio VSIX metadata](https://learn.microsoft.com/en-us/visualstudio/extensibility/vsix-extension-schema-2-0-reference)
