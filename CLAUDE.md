# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 프로젝트

브라우저에서 하는 1인용 한국어 던전 탐험 TRPG. 들어갈 때마다 새로 만들어지는 미로를 다니며 몬스터와 싸운다. 화면은 글자와 CSS로 그리고, 그림은 몬스터 SVG만 쓴다. 프레임워크 없는 JavaScript(ES 모듈) + Vite이며, 서버와 런타임 의존성이 없다.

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

- `src/rules/`: 주사위, 판정, 캐릭터, 전투, 선물, 미로 생성(`maze.js`). 시나리오와 게임 상태를 모르는 순수 함수.
- `src/engine/game.js`: 게임 진행의 입구. 화면은 `getActions(scenario, state)`가 준 목록만 그리고, 고른 `id`를 `act(scenario, state, id, rng)`에 넘겨 새 상태를 받는다. 조건 검사나 규칙 판단을 UI에 넣지 않는다.
- `src/engine/dungeon.js`: 던전 층 생성, 이동, 상자, 경험치. `game.js`가 부르며 상태를 직접 바꾼다. 공용 함수는 `state.js`에 있다.
- `src/scenarios/dungeon.json`: 몬스터, 아이템, 층 구성, 글. 다른 시나리오를 추가하면 `index.js`의 배열에 등록한다.
- `src/ui/app.js`: 제목, 캐릭터 생성, 게임 화면. `state.log`에 새로 추가된 항목만 화면에 덧붙인다.
- `src/ui/parts.js`: 상태창(체력, 소지품, 미니맵, 1인칭 화면)과 기록 한 줄을 그린다. 양피지, d20 모양, 미로의 벽은 모두 `style.css`의 CSS와 글자로 만든다. 몬스터 그림은 `src/assets/monsters/<몬스터 id>.svg`를 자동으로 찾고, 없으면 `face` 글자로 대신한다.
- `src/ui/dice.js`: `roll.mine`이 붙은 기록(플레이어의 판정)을 큰 주사위로 보여 준다. 결과는 엔진이 이미 정했고 저장도 끝난 상태이며, 연출만 한다.
- `src/storage.js`: localStorage 저장. 매 행동 뒤 저장하고 결말에 이르면 지운다.

### 지켜야 할 점

- `act`는 받은 상태를 바꾸지 않는다(내부에서 복제한 뒤 수정). 상태는 그대로 JSON으로 저장되므로 직렬화할 수 있는 값만 넣는다.
- 예전 저장을 불러왔을 때 문제가 될 만큼 상태의 형태를 바꾸면 `STATE_VERSION`을 올린다. 버전이 다른 저장은 불러오지 않고 무시한다.
- 난수는 항상 인자로 받은 `rng`로 굴린다. 테스트는 `tests/helpers.js`의 `dice(면, 눈, ...)`로 결과를 고정하므로, 주사위를 굴리는 순서나 횟수를 바꾸면 테스트도 바뀐다.
- 글은 `el()`로 텍스트 노드에 넣는다. `innerHTML`을 쓰지 않는다.

## 시나리오 형식

장면마다 `text`와, `dungeon` / `choices` / `combat` / `ending` 중 **정확히 하나**가 있어야 한다.

- 결과(outcome): `{ text?, effects?, next }`. 판정 없는 선택지, `check.success`, `check.failure`, `combat.win`, `combat.flee`가 모두 이 형태다.
- 효과: `damage`와 `heal`(주사위 식, 예: `"1d6"`, `"2d4+2"`), `addItem`, `removeItem`, `setFlag`.
- 선택지 조건 `requires`: `item`, `flag`, `notFlag`. 진행이 막히지 않도록 조건 없는 선택지가 장면마다 하나는 있어야 한다.
- 선택 항목: `combat.attackLabel`(기본값 "공격한다").
- 체력이 0이 되면 `next` 대신 `deathScene`으로 간다.

현재 시나리오는 던전 하나뿐이고 `choices`와 `combat` 장면은 쓰지 않지만, 엔진과 `tests/game.test.js`는 계속 지원한다.

### 던전 장면

`dungeon: { floors, win }`. 층마다 `size`(한 변의 칸 수), `monsters`(섞일 종류. 여러 번 적으면 자주 나옴), `monsterCount`, `chests`(아이템 id), `flavor`(빈 칸의 글), `guardian`(계단을 지키는 몬스터)을 적는다. 마지막 층의 `guardian`을 이기면 `win`으로 간다. 몬스터에 `flee`(도주 목표치)가 없으면 도망칠 수 없다.

- 방향 번호는 0 북, 1 동, 2 남, 3 서이고, 칸의 값은 뚫린 방향의 비트 합이다. 이동 행동(`move:forward` 등)은 `facing` 기준의 상대 방향이다.
- 내용물은 층에 들어갈 때 칸마다 정해진다(`contents`). 도망친 몬스터는 깎인 체력으로 그 칸에 남고, 이긴 몬스터는 다시 나오지 않는다.

`tests/scenarios.test.js`는 `tests/helpers.js`의 `dungeonBot`으로 100번 플레이해 승률이 50~95%인지 본다. 몬스터나 아이템 수치를 바꾸면 이 테스트로 난이도를 확인한다.

## 규칙 요약

전투가 아닐 때는 `actByFate`로 선택지 자체를 주사위로 정할 수 있다(전투 중에는 불가). 직접 행동(`act`)을 3번 해서 `fateCharge`를 모아야 한 번 쓸 수 있고, 쓰면 0이 된다. 쓸 때마다 운명점 1점(최대 3)을 받고, 플레이어의 판정·공격·도주가 실패하면 1점을 써서 자동으로 한 번 다시 굴린다.

캐릭터를 만들 때 능력치를 주사위에 맡기면(`randomStats`, 한 번만, 수정 불가) `src/rules/gifts.js`의 선물 하나를 무작위로 받는다. 능력치 하락이나 저주 같은 나쁜 선물(`bad`)도 있다.

d20 + 능력치 ≥ 목표치면 성공, 20은 무조건 성공, 1은 무조건 실패. 능력치는 힘·민첩·지혜(각 0~4, 합계 6). 최대 체력은 14 + 힘×2, 공격의 명중과 피해(1d6)에는 힘과 지혜 중 높은 쪽을 더하고, 피해에는 무기도 더한다. 적의 명중 목표치는 10 + 민첩 + 방어구. 경험치가 레벨×6이 되면 레벨이 올라 최대 체력 +3, 체력 절반 회복, 능력치 하나 +1.
