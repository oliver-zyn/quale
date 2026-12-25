// npm run wasm: compila casar.as.ts. O compilador vem pelo npx e não entra nas dependências do site.
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const opcoes = '-O3 --runtime stub --enable simd --importMemory --use abort= -o casar.wasm'
execSync(`npx --yes --package assemblyscript@0.28.21 asc casar.as.ts ${opcoes}`, {
  cwd: fileURLToPath(new URL('.', import.meta.url)),
  stdio: 'inherit',
})
