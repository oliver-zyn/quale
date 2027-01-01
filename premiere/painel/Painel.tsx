import { useRef, useState } from 'react'
import type { Busca } from '../../src/busca/contrato.ts'
import { Botao, BotaoIcone } from '../../src/pecas/Botoes.tsx'
import { plural, tempo } from '../../src/util/texto.ts'
import type { Adobe } from '../adobe.ts'
import type { SomNaLinha } from '../marcadores.ts'
import type { Andamento } from '../procura.ts'
import { FASES, usePainel } from './usePainel.ts'

const Procurando = ({ fase, parte }: Andamento) => (
  <div className="andamento">
    <label htmlFor="parte">{FASES[fase]}</label>
    <progress id="parte" value={parte} max={1} />
  </div>
)

const Motivo = ({ texto }: { texto: string }) => {
  const caixa = useRef<HTMLTextAreaElement>(null)
  const [copiou, setCopiou] = useState(false)
  // O painel abre do disco, onde o navegador não garante o `navigator.clipboard`.
  const copiar = () => {
    caixa.current!.select()
    setCopiou(document.execCommand('copy'))
  }
  return (
    <div className="motivo">
      <textarea ref={caixa} readOnly rows={5} value={texto} aria-label="Motivo do erro" />
      <Botao onClick={copiar}>{copiou ? 'Motivo copiado' : 'Copiar o motivo'}</Botao>
    </div>
  )
}

interface PropsDoSom {
  som: SomNaLinha
  escolhido: boolean
  aoEscolher: (sim: boolean) => void
  aoIr: () => void
  aoAbrir: () => void
}
const Som = ({ som, escolhido, aoEscolher, aoIr, aoAbrir }: PropsDoSom) => {
  const hora = tempo(som.segundo)
  const talvez = som.certeza === 'talvez'
  return (
    <li className="som">
      <label className="marca-do-som">
        <input
          type="checkbox"
          checked={escolhido}
          onChange={(e) => aoEscolher(e.target.checked)}
          aria-label={`Marcar ${som.nome}, em ${hora}${talvez ? ', talvez' : ''}`}
        />
      </label>
      <button type="button" className="ir" onClick={aoIr} title="Levar a agulha até o som">
        <span className="hora">{hora}</span>
        <span className="nome">
          {talvez && <i>Talvez </i>}
          {som.nome}
        </span>
      </button>
      <BotaoIcone
        icone="abrir"
        title="Abrir a página do som"
        aria-label={`Abrir a página de ${som.nome}`}
        onClick={aoAbrir}
      />
    </li>
  )
}

function resumo(sons: SomNaLinha[], fora: number) {
  const talvez = sons.filter((s) => s.certeza === 'talvez').length
  const aqui = sons.length
    ? `${plural(sons.length, 'som', 'sons')} neste clipe${talvez ? `, ${talvez} com “Talvez”` : ''}.`
    : 'Nenhum som do catálogo neste clipe.'
  if (!fora) return aqui
  const quantos = fora === 1 ? 'Há mais 1' : `Há mais ${fora}`
  return `${aqui} ${quantos} no arquivo, fora do pedaço que o clipe usa.`
}

export function Painel({ adobe, busca }: { adobe: Adobe; busca: Busca }) {
  const p = usePainel(adobe, busca)
  return (
    <>
      <header>
        <h1 className="marca">Qualé</h1>
        {!p.sons && !p.andamento && (
          <p>Selecione um clipe na linha do tempo para achar os efeitos sonoros dele.</p>
        )}
        {p.andamento ? (
          <>
            <Procurando {...p.andamento} />
            <Botao onClick={p.cancelar}>Cancelar</Botao>
          </>
        ) : (
          <Botao
            className={p.sons?.length ? '' : 'cheio'}
            disabled={p.ocupado}
            onClick={p.procurar}
          >
            {p.sons ? 'Procurar no clipe selecionado' : 'Procurar sons'}
          </Botao>
        )}
      </header>
      <main>
        {p.sons && !p.andamento && (
          <>
            <p className="resumo">{resumo(p.sons, p.foraDoClipe)}</p>
            {p.lento && (
              <p className="cuidado">
                Este clipe está em câmera lenta, o que ainda não foi testado. Confira o lugar dos
                marcadores.
              </p>
            )}
            <ol>
              {p.sons.map((som) => (
                <Som
                  key={som.id}
                  som={som}
                  escolhido={p.escolhidos.has(som.id)}
                  aoEscolher={(sim) => p.escolher(som.id, sim)}
                  aoIr={() => void p.irAte(som)}
                  aoAbrir={() => p.abrirPagina(som)}
                />
              ))}
            </ol>
          </>
        )}
      </main>
      <footer>
        <p role="status" className={p.recado?.erro ? 'recado erro' : 'recado'}>
          {p.recado?.texto}
        </p>
        {p.recado?.motivo && <Motivo key={p.recado.motivo} texto={p.recado.motivo} />}
        {!!p.sons?.length && !p.andamento && (
          <>
            <Botao className="cheio" disabled={p.ocupado || !p.quantos} onClick={p.criar}>
              {p.quantos
                ? `Criar ${plural(p.quantos, 'marcador', 'marcadores')}`
                : 'Marque os sons na lista para criar'}
            </Botao>
            <p className="nota">
              O Ctrl+Z não tira os marcadores e desfaz a sua última edição. Para tirar, use o botão
              abaixo.
            </p>
          </>
        )}
        {!p.andamento && (
          <Botao disabled={p.ocupado} onClick={p.tirar}>
            Tirar os marcadores do Qualé
          </Botao>
        )}
      </footer>
    </>
  )
}
