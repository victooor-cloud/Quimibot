QUIMIBOT — CAMADA GEMINI / KIRO

1. Configure API keys por variável de ambiente `GEMINI_API_KEYS` (separadas por vírgula) ou pelo array `api_keys` de `gemini/gemini_configs.json`. Não publique o arquivo com chaves preenchidas.
2. Instale as dependências de `requirements.txt` e execute `python app.py`.
3. O endpoint `/api/gemini/stream` transmite a resposta em SSE. A preferência de modelo escolhida a partir do nível do Jev fica em primeiro lugar; as chaves são rotacionadas entre solicitações e os demais modelos entram como fallback quando há falha transitória, limite de demanda ou incompatibilidade.
4. Os níveis do Jev são convertidos em tiers: none/minimum -> low; medium -> medium; advanced -> high. Low usa Gemini 3.5 Flash-Lite (3.1 Flash-Lite como fallback); medium usa Gemini 3.8 Flash (3.6 Flash como fallback); high prioriza Gemini 4 Carbon, seguido de Gemini 4 Hydrogen e Gemini 3.8 Flash. No Hydrogen, advanced pode usar `xhigh`; no Carbon e no Flash 3.8, o limite é `high`. O backend ajusta o nível automaticamente conforme o modelo realmente escolhido na rotação. A pesquisa é habilitada apenas nos modelos declarados compatíveis.
5. O prompt principal fica em `System Prompt/kiro_core.txt`. O prompt de nome da conversa fica em `System Prompt/first_response_chat_name.txt` e só é concatenado enquanto o chat ainda não recebeu título.
6. Prompts especializados futuros são arquivos .txt em `prompts/` e devem ser ativados pelo backend de forma explícita.
7. O parser reconhece `plot`, `chart`, `element`, `atom`, `periodic`, `slider`, `probability`, `funnel`, `flow`, `panel`, `window`, `diagram` e `minihtml`, além de Markdown, LaTeX, `<color>` e `<grad>`. A cerca `html` continua sendo caixa de código; `minihtml` gera uma prévia isolada.
8. Os arquivos `retry.png` e `square.png` já estão incluídos em `static/assets/images/` e são usados nas ações Retry e Stop.


CAMADAS CONDICIONAIS DE PROMPT
- `system_prompt_files` contém a prompt-base fixa do Kiro.
- `first_response_prompt_file` é concatenado somente quando a conversa ainda não tem título.
- `prompt_routes` permite anexar TXT conforme `calculation_route`, `thinking_level`, `web` e `task_kind` detectados pelo Jev.
- A interface também pode enviar `promptFiles` e `agentInstructions`; o backend valida os caminhos TXT dentro desta pasta.
- Regras de rota começam com listas vazias de arquivos: adicione o caminho relativo, por exemplo `prompts/eli5.txt`, quando o módulo for criado.

Nota de compatibilidade: o backend remove parâmetros de amostragem customizados nos modelos Gemini 4 que não os aceitam.


PESQUISA GOOGLE
- A disponibilidade do Google Search depende do modelo e do tier da API. Gemini 4 Carbon não está disponível no Free tier, e o grounding dos modelos Gemini 3/4 tem cotas e cobrança por pesquisa após a franquia indicada pelo Google. Confira a página de preços antes de habilitar em produção; se a API rejeitar a ferramenta, o Kiro deve apresentar o erro e nunca fingir que pesquisou.

MINI-HTML
- Use a cerca `minihtml` ou `janela-html` para uma prévia HTML/CSS isolada. JavaScript inline é permitido dentro de iframe `sandbox="allow-scripts"` com origem opaca; conexões externas, embeds, formulários, navegação e acesso ao aplicativo permanecem bloqueados. Use `slider` quando precisar de um controle nativo integrado aos cálculos do app. A cerca comum `html` continua apresentando código-fonte copiável.

8. DIAGNÓSTICO DE FALHAS (v4)
- HTTP 429 é classificado usando os detalhes retornados pelo Google: limite por minuto, cota diária, cota de grounding/pesquisa, limite temporário baseado em gasto e saldo pré-pago insuficiente não são apresentados como se fossem o mesmo problema.
- Uma chave diferente não aumenta a cota quando todas as chaves pertencem ao mesmo projeto Google. A rotação continua útil para disponibilidade quando as chaves pertencem a projetos com cotas independentes; a rotação de modelos pode ajudar quando o limite é específico de um modelo.
- Se o Google retornar uma resposta HTTP 200 sem texto, o backend verifica `promptFeedback.blockReason` e `Candidate.finishReason`. Bloqueios SAFETY/RECITATION são mostrados diretamente; uma resposta vazia sem bloqueio tenta o próximo modelo configurado.
- A chave é enviada pelo cabeçalho `x-goog-api-key`, não como parâmetro da URL.
- O frontend processa também o último evento SSE caso o stream termine sem um delimitador extra, e os títulos dos painéis de erro variam conforme a causa detectada.
