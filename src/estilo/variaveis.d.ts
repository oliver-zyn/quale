import 'react'

declare module 'react' {
  // Variáveis de CSS no `style`: posições calculadas na hora, que não podem morar nos tokens.
  interface CSSProperties {
    [variavel: `--${string}`]: string | number | undefined
  }
}
