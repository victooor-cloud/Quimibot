PROMPTS ESPECIALIZADOS DO QUIMIBOT

Adicione prompts extras como arquivos .txt nesta pasta. O backend concatena o prompt base com cada arquivo explicitamente indicado em `promptFiles` na requisição ou registrado em `system_prompt_files` no `gemini_configs.json`.

A instrução de nome de conversa fica separada em `System Prompt/first_response_chat_name.txt` e é concatenada apenas na primeira chamada de IA do chat (enquanto não houver `chat.title`). Ela não deve ser adicionada ao prompt principal.

Sugestões de módulos futuros: eli5.txt, mito_ou_verdade.txt, tutor_socratico.txt, laboratorio_virtual.txt, revisao_de_exercicios.txt. Cada módulo deve definir finalidade, quando ativar, como responder e limites; não deve duplicar a identidade base do Kiro.
