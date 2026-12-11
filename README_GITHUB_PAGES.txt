QUIMIBOT — VERSÃO ESTÁTICA PARA GITHUB PAGES

ESTRUTURA
- index.html: entrada do site
- static/: CSS, JavaScript, fontes e imagens
- gemini/: configuração dos modelos e prompts do Kiro
- Não existe app.py, Flask, Python, servidor próprio ou etapa de build.

PUBLICAR
1. Crie um repositório no GitHub.
2. Envie TODO o conteúdo desta pasta para a raiz do repositório (index.html deve ficar na raiz).
3. No GitHub, abra Settings > Pages.
4. Em Build and deployment, selecione Deploy from a branch.
5. Escolha a branch main e a pasta /(root), depois Save.
6. Aguarde o GitHub publicar e abra o endereço mostrado em Settings > Pages.

CHAVE GEMINI
- O sistema conserva a chave padrão que já estava no gemini/gemini_configs.json.
- O botão de engrenagem no topo abre as configurações para inserir uma chave pessoal.
- A chave pessoal é salva no localStorage do navegador e tem prioridade sobre a padrão.
- Para voltar à chave padrão, apague o campo e salve.
- ATENÇÃO: qualquer chave que esteja no arquivo público do GitHub pode ser vista e copiada por visitantes. Limites e cobranças/quota da chave padrão ficam sob responsabilidade do proprietário.

OBSERVAÇÕES
- A comunicação com a Gemini API é feita diretamente pelo navegador.
- O envio de anexos usa a Gemini Files API diretamente.
- O navegador precisa estar online e permitir as chamadas à API do Google.
- O histórico e as preferências locais continuam no armazenamento do navegador; limpar os dados do site pode apagá-los.
- Arquivos enviados à Gemini Files API ficam sujeitos à expiração definida pelo Google. Se uma referência temporária expirar, reenvie o anexo.
- Modelos, cotas, permissões da API e disponibilidade de recursos são controlados pelo Google e podem mudar.
