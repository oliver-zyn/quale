import './estilo/tokens.css'
import './estilo/base.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { BUSCA } from './busca/ligada.ts'
import { guardaDoNavegador } from './lista/guarda.ts'

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <App busca={BUSCA} guarda={guardaDoNavegador()} />
  </StrictMode>,
)
