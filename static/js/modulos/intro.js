/**
 * Apresentação demonstrativa do Kiro para caminhos locais que não acionam a IA.
 * Também funciona como vitrine de títulos, cores, LaTeX, tabela, scriptbox e widgets visuais.
 */
export function introMessage({ eli5 = false } = {}) {
  const eli5Note = eli5
    ? `> 🧒 **Modo eli5 ligado!** Quando chegar o back end, eu explico tudo bem simples, com exemplos do dia a dia — como se você tivesse 5 anos.\n\n`
    : '';
  return `${eli5Note}# **Opa, tudo bem? Eu sou o Kiro!** 👋

Prazer! Sou a IA do **QuimiBot** — seu parceiro de papo para <color #5ab0ff>Química</color>, <color #ff7eb6>Física</color>, <color #35d6a4>Biologia</color>, <color #ffb020>Matemática</color> e _Ciências_ em geral. Pode perguntar do jeito que vier na cabeça: aqui **não existe pergunta boba**. 😄

## Como eu converso
- 🧠 Explico **passo a passo**, com exemplos do dia a dia
- 🧒 Escreva eli5 na mensagem e eu simplifico tudo (repare: a palavra fica azul, é o nosso sinal!)
- 🧪 Calculo equações, massas molares, balanceio reações e desenho gráficos — digite **/ajuda**

## Matemática bonita, direto no papo
A fórmula que todo mundo ama:

$$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$

E a química também fica elegante: $\\ce{2H2 + O2 -> 2H2O}$

## Um gostinho visual
Olha só o **carbono**, o elemento da vida:

\`\`\`element
C
\`\`\`

E duas ondas que se parecem — mas estão defasadas:

\`\`\`plot
titulo: Seno e cosseno
sin(x); cos(x)
x: -7..7
\`\`\`

| Estado | Partículas | Forma |
|:--|:-:|:-:|
| **Sólido** | juntinhas | fixa |
| **Líquido** | soltas | do recipiente |
| **Gás** | bem longe | se espalha |

## Espiadinha no código
\`\`\`python
import math

def ph(concentracao_h):
    return -math.log10(concentracao_h)

print(ph(1e-7))  # 7.0 → neutro
\`\`\`

Bora? Manda sua primeira pergunta ou toque no **+** para abrir minhas ferramentas! 🚀`;
}
