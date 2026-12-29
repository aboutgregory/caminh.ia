import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// a v1 é servida em repertorio.bho.digital/caminho (rewrite no projeto do Repertório).
// o build sai em dist/caminho para os arquivos já existirem nesse caminho na Vercel.
export default defineConfig({
  base: '/caminho/',
  build: { outDir: 'dist/caminho', emptyOutDir: true },
  // só VITE_* e as duas variáveis públicas da integração Supabase entram no bundle
  envPrefix: ['VITE_', 'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'],
  plugins: [react()],
})
