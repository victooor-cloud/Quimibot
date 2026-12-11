# QuimiBot · GitHub Pages

Esta versão é um site estático: a interface, os cálculos locais e a comunicação com o Gemini são executados no navegador usando HTML, CSS e JavaScript. **Não precisa de Python, Flask, servidor próprio, build ou dependências npm.**

## Publicar

1. Envie o conteúdo desta pasta para a raiz do repositório GitHub (o arquivo `index.html` precisa ficar na raiz publicada).
2. Abra **Settings → Pages** no repositório.
3. Em **Build and deployment**, escolha **Deploy from a branch**.
4. Selecione a branch usada (por exemplo, `main`) e a pasta **/(root)**; salve.
5. Abra o endereço que o GitHub Pages mostrar.

O site usa caminhos relativos, então também funciona quando publicado em um endereço de projeto, como `usuario.github.io/nome-do-repositorio/`.

## Configuração Gemini

O cliente lê `gemini/gemini_configs.json` e os prompts `.txt` da pasta `gemini/`. O arquivo `gemini/gemini_configs.json` foi mantido sem alterações nesta conversão. Os níveis, modelos, rotas de prompt, parâmetros, pesquisa Google e tentativas de fallback continuam sendo definidos por ele.

## Atenção às chaves de API

Como o GitHub Pages não executa um servidor, o navegador precisa ler as chaves do arquivo JSON e enviar as solicitações diretamente ao Google. **Isso torna as chaves visíveis para qualquer visitante** (inclusive pelo painel de rede/fonte do navegador), mesmo que o JSON não apareça como um link na interface. Um repositório público expõe esse arquivo a todos. Não publique chaves que você não queira tornar públicas: para manter uma chave realmente privada, é necessário usar um serviço intermediário no servidor (por exemplo, uma função/worker), o que deixa de ser uma hospedagem exclusivamente estática.

O conteúdo das conversas e anexos é enviado diretamente ao serviço Gemini conforme a interação do usuário. O classificador JEV externo já existente também continua sendo chamado pelo navegador.

## Arquivos principais

- `index.html`: entrada estática do site.
- `static/`: CSS, JavaScript, fontes e imagens.
- `gemini/`: configuração e arquivos de prompt usados pelo Kiro.
- `static/js/modulos/gemini-client.js`: cliente Gemini do navegador, incluindo streaming e envio de anexos.

Os arquivos Python do servidor Flask e os testes Python foram removidos do pacote de publicação. O histórico de conversas permanece armazenado localmente no navegador.
