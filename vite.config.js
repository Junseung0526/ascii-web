import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' 라서 GitHub Pages 저장소 이름이 뭐든 경로가 맞음
export default defineConfig({ plugins: [react()], base: './' })
