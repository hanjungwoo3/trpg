import { defineConfig } from 'vite'

// 상대 경로로 빌드해야 GitHub Pages의 /trpg/ 하위 주소에서도 열린다.
export default defineConfig({ base: './' })
