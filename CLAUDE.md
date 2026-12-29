# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 프로젝트

브라우저에서 하는 1인용 한국어 텍스트 TRPG. **이미지 없이 글자로만** 진행한다. 프레임워크 없는 JavaScript(ES 모듈) + Vite이며, 서버와 런타임 의존성이 없다.

## 명령

```sh
npm run dev                                   # 개발 서버
npm run build                                 # dist/에 정적 빌드
npm test                                      # 전체 테스트 1회 실행
npx vitest run tests/rules.test.js            # 파일 하나만
npx vitest run tests/rules.test.js -t "치명타"  # 테스트 하나만
```

린터는 설정되어 있지 않다.

## 배포

`main`에 push하면 `.github/workflows/deploy.yml`이 테스트와 빌드를 거쳐 GitHub Pages(https://hanjungwoo3.github.io/trpg/)에 배포한다. 테스트가 실패하면 배포되지 않는다. 하위 경로에서 열리므로 `vite.config.js`의 `base: './'`를 유지한다.

## 구조

의존 방향은 `ui → engine → rules` 한쪽이다. `rules`와 `engine`은 DOM과 localStorage를 쓰지 않는다.

- `src/rules/`: 주사위, 판정, 캐릭터, 전투 계산. 시나리오와 게임 상태를 모르는 순수 함수.
- `src/engine/game.js`: 게임 진행 전체. 화면은 `getActions(scenario, state)`가 준 목록만 그리고, 고른 `id`를 `act(scenario, state, id, rng)`에 넘겨 새 상태를 받는다. 조건 검사나 규칙 판단을 UI에 넣지 않는다.
- `src/scenarios/*.json`: 이야기 데이터. `index.js`의 배열에 등록해야 게임과 테스트에 나타난다.
- `src/ui/app.js`: 제목, 캐릭터 생성, 게임 화면. `state.log`에 새로 추가된 항목만 화면에 덧붙인다.
- `src/storage.js`: localStorage 저장. 매 행동 뒤 저장하고 결말에 이르면 지운다.

### 지켜야 할 점

- `act`는 받은 상태를 바꾸지 않는다(내부에서 복제한 뒤 수정). 상태는 그대로 JSON으로 저장되므로 직렬화할 수 있는 값만 넣는다.
- 상태의 형태를 바꾸면 `STATE_VERSION`을 올린다. 버전이 다른 저장은 불러오지 않고 무시한다.
- 난수는 항상 인자로 받은 `rng`로 굴린다. 테스트는 `tests/helpers.js`의 `dice(면, 눈, ...)`로 결과를 고정하므로, 주사위를 굴리는 순서나 횟수를 바꾸면 테스트도 바뀐다.
- 글은 `el()`로 텍스트 노드에 넣는다. `innerHTML`을 쓰지 않는다.

## 시나리오 형식

장면마다 `text`와, `choices` / `combat` / `ending` 중 **정확히 하나**가 있어야 한다.

- 결과(outcome): `{ text?, effects?, next }`. 판정 없는 선택지, `check.success`, `check.failure`, `combat.win`, `combat.flee`가 모두 이 형태다.
- 효과: `damage`와 `heal`(주사위 식, 예: `"1d6"`, `"2d4+2"`), `addItem`, `removeItem`, `setFlag`.
- 선택지 조건 `requires`: `item`, `flag`, `notFlag`. 진행이 막히지 않도록 조건 없는 선택지가 장면마다 하나는 있어야 한다.
- 체력이 0이 되면 `next` 대신 `deathScene`으로 간다.

`tests/scenarios.test.js`는 등록된 모든 시나리오의 연결을 검사하고 2,000번 무작위로 플레이해, 항상 끝나는지와 모든 결말이 나오는지 확인한다. 아주 드문 결말을 추가하면 이 테스트가 실패할 수 있다.

## 규칙 요약

d20 + 능력치 ≥ 목표치면 성공, 20은 무조건 성공, 1은 무조건 실패. 능력치는 힘·민첩·지혜(각 0~4, 합계 6). 최대 체력은 14 + 힘×2, 플레이어 피해는 1d6 + 힘, 적의 명중 목표치는 10 + 민첩.
