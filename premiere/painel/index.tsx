import '../remendos.ts'
import '../../src/estilo/tokens.css'
import '../../src/estilo/base.css'
import './painel.css'
import { createRoot } from 'react-dom/client'
import { criarBusca } from '../../src/busca/navegador.ts'
import { adobe } from '../cep/cep.ts'
import { Painel } from './Painel.tsx'

createRoot(document.getElementById('app')!).render(<Painel adobe={adobe} busca={criarBusca()} />)
