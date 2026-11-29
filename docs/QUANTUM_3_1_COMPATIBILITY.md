# Quantum 3.1 호환성 검토

제공된 `com.photonengine.quantum` 3.1.0 패키지의 변경 기록, 동봉 매뉴얼, CodeGen 파서와 내장 타입 목록을 현재 QTN 편집 기능과 비교했다. 패키지의 소스 revision은 `10cb40ea04c36f12de01e0f9f7d3ce7512dba163`이다. SDK 파일과 DLL은 저장소에 포함하지 않는다.

## 편집기에서 대응한 변경

| 3.1 기능 | 기존 동작 | 대응 |
| --- | --- | --- |
| `table component` | 타입은 남지만 `table`을 잃고, 미완성 선언 뒤에서 범위가 틀어짐 | 수식어와 선언 범위 보존, 완성·hover·색상 지원 |
| 타입의 `public`, `internal` | 접근 제한자를 잃음 | 기존 타입 모델의 수식어로 보존 |
| 필드의 `public`, `internal`, `private` | 제한자를 타입으로 읽어 잘못된 필드 생성 | 실제 필드 이름·타입과 제한자 보존, 완성·색상 지원 |
| `signal struct Name(...)` | `struct`를 시그널 이름으로 읽고 매개변수를 잃음 | 이름·매개변수·정의 이동·심볼·타입 색상과 매개변수 완성 지원 |
| `#ifdef`, `#ifndef`, `#else`, `#endif` | 필드가 사라지거나 가짜 enum 멤버가 생김 | 지시문과 조건 심볼을 구문에서 분리, 양쪽 분기 보존 |
| `#pragma module Name` | 일반 pragma로 이미 읽지만 다음 줄을 값으로 삼킬 수 있음 | 줄 경계 복구, pragma 키 완성에 `module` 포함 |
| 컴포넌트 import | 크기 없는 기본형은 이미 지원, 크기·저장 방식 수식어가 누락됨 | 크기 있는 형식과 `table`·`singleton component` 형식 지원 |
| `GameTimer`, `CharacterJoint3D`, `EntityGroup` | 이름만 읽고 내장 타입으로 안내하지 못함 | SDK 목록에 근거한 완성·hover·TextMate 색상 추가 |
| CodeGen 속성 | 일반 속성으로 읽지만 전용 안내가 없음 | `CodeGen`, `UnityNavMeshArea` 완성·hover 추가 |

`#pragma` 키 완성은 SDK에서 확인한 `max_players`, `max_components`, `constants_class_name`, `module`을 제공한다. `CodeGen` 설명은 3.1의 `NoMonoBehaviour`, `PartialMonoBehaviour` 이름을 사용한다. 예전 옵션을 포함한 임의의 속성 인자는 계속 파싱한다.

### 조건부 컴파일의 범위

편집기는 Unity의 `GeneratorOptions.Defines`를 받지 않는다. 따라서 조건을 평가하지 않고 양쪽 분기의 선언을 인덱싱한다. 중첩 지시문과 같은 줄의 지시문도 처리한다. 같은 타입이 여러 분기에 있으면 기존 분할 선언 처리처럼 필드와 선언 위치가 합쳐질 수 있다.

SDK는 활성 분기만 컴파일한다. `.qtn`의 `#define FLAG 1`을 추가하는 것만으로 `#ifdef FLAG`가 활성화되지는 않는다. 빌드 설정의 심볼과 QTN 상수는 구분해야 한다. 비활성 분기의 잘못된 문법을 완전히 무시하는 컴파일러 동작까지 재현하지 않는다.

이 확장은 컴파일러 진단을 게시하지 않는다. 접근 제한자 조합, 시그널 속성 금지, `signal struct`의 `ref` 제한 등 SDK의 의미 검증은 Quantum CodeGen이 담당한다. 새 선언과 복구를 지원해도 코드 생성 결과의 유효성을 보장하는 것은 아니다.

### 예제

```qtn
#pragma module Combat

internal struct Damage {
  public FP Amount;
}

table component Health {
#ifdef ENABLE_COOLDOWN
  private GameTimer Cooldown;
#else
  public FP Shield;
#endif
  Damage Last;
}

signal struct OnDamage(Damage value, entity_ref target);
import table component ExternalHealth;
```

기존 3.0의 일반 컴포넌트, 시그널, 분할 선언과 `@`로 이스케이프한 이름은 유지한다. `table`과 `singleton`을 동시에 지정하는 등 SDK에서 허용하지 않는 조합을 추천하는 예제로 사용하지 않는다.

## 확장 코드 변경이 필요 없는 SDK 변경

| SDK 변경 | 판정 |
| --- | --- |
| `Quantum.Deterministic.dll`의 `Quantum.Engine.dll` 통합 | 이 확장은 Quantum DLL을 로드하지 않으므로 IDE 런처·Node 번들 변경 불필요 |
| 독립 실행 .NET 프로젝트의 `net10.0` 전환 | 공유 서버는 Node로 실행된다. 확장의 .NET 또는 JDK 타깃 변경 근거가 아님 |
| Globals 레이아웃, event ID 속성, 모듈별 C# 출력 | C# 생성은 SDK 책임. QTN 선언 모델에 생성 코드 레이아웃을 넣지 않음 |
| union의 `TryGet<Field>`, 명령·물리·NavMesh·뷰 API 변경 | C# API 변경이며 현재 QTN LSP 기능 범위에 해당하지 않음 |
| LUT 제거, 시간 배율, 프레임 복사·콜백 기본값 변경 | 게임 프로젝트 마이그레이션 사항. 이 확장이 게임 파일을 변경하지 않음 |

게임 프로젝트를 3.1로 올릴 때는 Quantum CodeGen을 다시 실행하고 공식 마이그레이션 가이드를 따라야 한다. `FrameTimer`는 계속 제공한다. 시간 배율에 맞춰 정지하거나 느려져야 하는 타이머에는 새 `GameTimer`가 필요하다.

## 재현 가능한 검증

- `npm run verify`는 타입 검사, 도구 테스트, LSP 단위 테스트, stdio 프로토콜, TextMate 단위·스냅샷을 실행한다.
- `npm run verify -- --profile package`는 위 검증에 새 VSCode VSIX 생성과 추출한 서버 실행을 추가한다.
- `npm run test:package -- jetbrains <zip>` 또는 `-- vs <vsix>`는 해당 패키지의 서버와 전용 Node를 실행한다.
- 패키지 검사에는 3.1 문서의 조건부 필드, 새 내장 타입 완성·hover, `signal struct`의 이름과 매개변수 정의 이동을 검사하는 사례를 추가했다. 이전 서버 번들에 대한 같은 프로토콜 사례는 실패한다.
- `quantum31-parser.test.ts`, `quantum31-completion.test.ts`, `tests/unit/quantum31.qtn.test`는 일반 입력과 미완성 입력의 회귀를 검사한다.

패키지 실행 검증은 실제 VSCode·Rider·Visual Studio의 UI 조작 검증과 다르다. macOS에서 Visual Studio의 Windows 런타임을 실행했다고 해석하지 않는다. 실행별 결과는 `.artifacts/verification/`의 보고서와 CI 로그에서 확인한다. 대형 Unity 프로젝트 성능 측정과 게임의 3.1 마이그레이션 검증은 포함하지 않는다.

## 근거

- [SDK 3.1 새 기능](https://doc.photonengine.com/quantum/v3/getting-started/whats-new/whats-new-3.1)
- [SDK 3.1 변경 기록](https://doc.photonengine.com/quantum/v3/getting-started/release-notes/release-notes-3.1)
- [SDK 3.1 마이그레이션](https://doc.photonengine.com/quantum/v3/getting-started/migration-guide/migration-guide-3.1)
- [공식 QTN DSL](https://doc.photonengine.com/quantum/v3/manual/quantum-ecs/dsl)
- 제공된 SDK의 `package.json`, `CHANGELOG.md`, `QuantumDocumentation.zip`, `Documentation~/manual/quantum-project.md`, `Editor/Assemblies/Quantum.CodeGen.Qtn.dll`, `Assemblies/Quantum.Engine.dll`
