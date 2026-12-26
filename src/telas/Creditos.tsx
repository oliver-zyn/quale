import './creditos.css'
import { LICENCA, MUDANCAS, SONS_DA_ABERTURA } from '../abertura/sons.ts'
import { Botao, NOVA_ABA } from '../pecas/Botoes.tsx'

export const Creditos = ({ aoVoltar }: { aoVoltar: () => void }) => (
  <div className="creditos">
    <h1 className="nome titulo">Créditos dos sons</h1>
    <p>
      As gravações da abertura vêm do SoundBible. {MUDANCAS} Todas estão sob a mesma licença:
    </p>
    <a href={LICENCA.endereco} {...NOVA_ABA}>
      {LICENCA.nome}
    </a>
    <ul>
      {SONS_DA_ABERTURA.map(({ nome, autor, pagina }) => (
        <li key={pagina}>
          <a href={pagina} {...NOVA_ABA}>
            {nome}
          </a>
          <span>de {autor}</span>
        </li>
      ))}
    </ul>
    <Botao className="cheio" onClick={aoVoltar}>
      Voltar ao início
    </Botao>
  </div>
)
