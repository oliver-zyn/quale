import './estilo/tokens.css'
import './estilo/base.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { BUSCA } from './busca/ligada.ts'
import { guardaDoNavegador } from './lista/guarda.ts'

// Os fios apontam para o meio das letras: com a fonte de reserva, sairiam do lugar.
const fontes = ['400', '500'].map((peso) => document.fonts.load(`${peso} 28px "Zilla Slab"`))
const semEsperarDemais = new Promise((r) => setTimeout(r, 1500))
await Promise.race([Promise.allSettled(fontes), semEsperarDemais])

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <App busca={BUSCA} guarda={guardaDoNavegador()} />
  </StrictMode>,
)
