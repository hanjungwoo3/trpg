import { defineConfig } from 'vite'

export default defineConfig({
  // 상대 경로로 빌드해야 GitHub Pages의 /trpg/ 하위 주소에서도 열린다.
  base: './',
  // 한 판을 끝까지 하는 테스트가 GitHub의 느린 컴퓨터에서도 끝나도록 넉넉히 둔다.
  test: { testTimeout: 30_000 },
})
