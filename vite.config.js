import { defineConfig } from 'vite'
import {campusChannels} from './tools/chat-server.mjs'

export default defineConfig({
  base: './',plugins:[campusChannels()],
  build: { rollupOptions: { input: ['index.html', 'Jiading-Landmarks.html'] } },
})
