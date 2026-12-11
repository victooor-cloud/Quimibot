/**
 * QuimiBot Suggestions
 * Sugestões (labels) da tela inicial. Cada item vira uma mensagem do usuário ao ser clicado.
 * (Arquivo original corrigido: virou um módulo ES com lista + sorteio.)
 */

const QuimiSuggestions = {

  items: [
  // CHEMISTRY
    {
      id: "chemistry",
      category: "chemistry",
      title: "O que acontece quando misturamos coisas?",
      description: "Nem toda mistura é tão simples.",
      icon: "🧪",
      prompt: "Explique o que acontece quimicamente quando misturamos diferentes substâncias. Mostre exemplos interessantes do cotidiano."
    },

    {
      id: "periodic-table",
      category: "chemistry",
      title: "A tabela periódica esconde muita coisa?",
      description: "Conheça os elementos de um jeito diferente.",
      icon: "⚛️",
      prompt: "Apresente alguns elementos químicos fascinantes da tabela periódica, contando suas propriedades, curiosidades e aplicações surpreendentes."
    },

    {
      id: "chemical-reactions",
      category: "chemistry",
      title: "Como uma reação química acontece?",
      description: "O que muda durante uma reação?",
      icon: "🔥",
      prompt: "Explique como acontecem as reações químicas, o que ocorre com os átomos e como identificar uma transformação química usando exemplos visuais e cotidianos."
    },

    {
      id: "water",
      category: "chemistry",
      title: "Afinal, o que existe dentro da água?",
      description: "Uma substância muito mais interessante do que parece.",
      icon: "💧",
      prompt: "Explique a composição molecular da água, suas propriedades incomuns e por que ela é tão importante para a vida."
    },

    {
      id: "acid",
      category: "chemistry",
      title: "O que torna algo ácido?",
      description: "Do limão aos produtos do cotidiano.",
      icon: "🍋",
      prompt: "Explique o que são ácidos e bases, como funcionam na química e onde podemos encontrá-los no cotidiano. Apresente exemplos interessantes."
    },

    {
      id: "atoms",
      category: "chemistry",
      title: "Como seria observar um átomo?",
      description: "Uma viagem ao mundo microscópico.",
      icon: "⚛️",
      prompt: "Como os átomos são estruturados? Explique prótons, nêutrons, elétrons e como os cientistas conseguem estudar algo tão pequeno."
    },

    {
      id: "fire",
      category: "chemistry",
      title: "Por que o fogo tem cores diferentes?",
      description: "Existe química até nas chamas.",
      icon: "🔥",
      prompt: "Por que as chamas podem apresentar diferentes cores? Explique a relação entre temperatura, energia e emissão de luz pelos elementos."
    },

    {
      id: "rust",
      category: "chemistry",
      title: "Por que o ferro enferruja?",
      description: "Uma transformação acontecendo diante dos olhos.",
      icon: "🔩",
      prompt: "Explique o processo químico de formação da ferrugem, o papel do oxigênio e da água e como podemos evitar essa transformação."
    },

    {
      id: "food-chemistry",
      category: "chemistry",
      title: "A química que existe nos alimentos",
      description: "Muito além dos ingredientes.",
      icon: "🍓",
      prompt: "Mostre como a química está presente nos alimentos, explicando fenômenos como caramelização, fermentação, oxidação e conservação."
    },

    {
      id: "glow",
      category: "chemistry",
      title: "Como algumas substâncias brilham?",
      description: "A química também pode iluminar.",
      icon: "✨",
      prompt: "Explique fenômenos como fluorescência, fosforescência e quimiluminescência, mostrando por que algumas substâncias conseguem emitir luz."
    },

    {
      id: "chemistry-daily",
      category: "chemistry",
      title: "A química escondida no seu quarto",
      description: "Você está cercado por ela.",
      icon: "🧴",
      prompt: "Identifique e explique fenômenos e materiais químicos presentes em um quarto comum, desde plásticos e tecidos até cosméticos e eletrônicos."
    },

    {
      id: "molecules",
      category: "chemistry",
      title: "Por que as moléculas têm formatos?",
      description: "O formato muda tudo!",
      icon: "🧬",
      prompt: "Explique como e por que as moléculas possuem diferentes geometrias, como essas formas se relacionam com as ligações químicas e como influenciam suas propriedades."
    },

    {
      id: "chemistry-myths",
      category: "chemistry",
      title: "Química: mito ou verdade?",
      description: "Será que você sabe mesmo?",
      icon: "🔬",
      prompt: "Vamos jogar química: mito ou verdade? Apresente uma afirmação curiosa sobre química, espere minha resposta e depois revele a explicação científica."
    },

    {
      id: "chemistry-experiment",
      category: "chemistry",
      title: "Me mostra algo incrível da química",
      description: "Uma experiência para despertar curiosidade.",
      icon: "🧪",
      prompt: "Apresente uma experiência de química simples, segura e interessante que possa ser compreendida em casa. Explique os materiais, o procedimento, o fenômeno observado e a explicação científica. Não sugira misturas perigosas."
    },

    {
      id: "chemical-bonds",
      category: "chemistry",
      title: "Por que os átomos se ligam?",
      description: "O que mantém tudo unido?",
      icon: "🔗",
      prompt: "Explique por que os átomos formam ligações químicas, apresentando ligações iônicas, covalentes e metálicas com exemplos do cotidiano."
    },

    {
      id: "chemistry-universe",
      category: "chemistry",
      title: "Do que o universo é feito?",
      description: "Uma pergunta gigantesca.",
      icon: "🌌",
      prompt: "Explique quais elementos químicos existem no universo, como eles se formaram nas estrelas e como deram origem à matéria que conhecemos."
    }
  ],

  history: [],

  // Sorteia `count` sugestões sem repetir as últimas exibidas.
  pick(count = 4) {
    const fresh = this.items.filter(i => !this.history.includes(i.id));
    const pool = (fresh.length >= count ? fresh : this.items).slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const chosen = pool.slice(0, count);
    this.history = [...this.history, ...chosen.map(c => c.id)].slice(-this.items.length + count);
    return chosen;
  }

};

export default QuimiSuggestions;
