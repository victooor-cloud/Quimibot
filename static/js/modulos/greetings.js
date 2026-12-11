
/**
 * QuimiBot Greeting Engine
 * Version: 1.0.0
 *
 * Generates natural, friendly and contextual
 * opening messages for new conversations.
 *
 * No external API required.
 */

const QuimiGreetings = {

  config: {
    antiRepeat: 5,

    probabilities: {
      morning: {
        greeting: 0.65,
        general: 0.35
      },

      afternoon: {
        greeting: 0.55,
        general: 0.45
      },

      evening: {
        greeting: 0.50,
        general: 0.50
      },

      night: {
        greeting: 0.35,
        general: 0.65
      }
    }
  },

  history: [],

  // ----------------------------------
  // TIME CONTEXT
  // ----------------------------------

  getTimePeriod(date = new Date()) {
    const hour = date.getHours();

    if (hour >= 5 && hour < 12) return "morning";
    if (hour >= 12 && hour < 18) return "afternoon";
    if (hour >= 18 && hour < 23) return "evening";

    return "night";
  },

  // ----------------------------------
  // CONTEXTUAL GREETINGS
  // ----------------------------------

  greetings: {

    morning: [
      "Bom diaaa! ☀️ Dormiu bem?",
      "Acordou! O que temos para hoje?",
      "Bom dia! Como começou seu dia?",
      "Opa, bom dia! Já está na ativa?",
      "Bom dia! Bora começar com uma boa descoberta?",
      "E aí, já tomou aquele café?",
      "Um novo dia, novas possibilidades! Como posso ajudar?",
      "Bom dia! Qual vai ser a aventura de hoje?",
      "Olha só quem apareceu! Bom dia! 😁",
      "Bom dia! Espero que seu dia esteja indo bem.",
      "Acordou com alguma dúvida interessante?",
      "Bom diaaa! O que manda por aí?",
      "Opa! Mais um dia para descobrir coisas novas.",
      "Como estamos nessa manhã?",
      "Bom dia! Preparado para o que vier?"
    ],

    afternoon: [
      "Boa tarde! Como tá sendo o dia?",
      "E aí! Sobreviveu à manhã? KKK",
      "Boa tarde! Qual é a boa?",
      "Opa! Como estão as coisas por aí?",
      "Boa tarde! Chegou com alguma novidade?",
      "E aí, como vai essa tarde?",
      "Olha quem apareceu! 😎",
      "Boa tarde! O que vamos explorar hoje?",
      "Opa! Espero que esteja tudo tranquilo.",
      "Já estamos na metade do dia! O que manda?",
      "Boa tarde! Tem alguma coisa na cabeça?",
      "E aí! Bora conversar um pouco?",
      "Como está indo sua tarde?",
      "Cheguei! Qual é a missão?",
      "Boa tardeaa! Pode mandar!"
    ],

    evening: [
      "Boa noite! Como foi seu dia?",
      "Olha só, já tá ficando tarde! O que manda?",
      "Boa noiteee! 🌙",
      "E aí! Como terminou seu dia?",
      "Opa! Finalmente um tempinho livre?",
      "Boa noite! Qual é a boa de hoje?",
      "Mais um dia chegando ao fim. Como você está?",
      "E aí, tudo tranquilo por aí?",
      "Boa noite! Bora descobrir alguma coisa?",
      "Chegou a hora de relaxar um pouco. O que manda?",
      "Opa! Como estão as coisas nessa noite?",
      "Já estamos no modo noturno! 🌙",
      "Boa noite! Tem alguma dúvida me esperando?",
      "E aí! Como foi o dia de hoje?",
      "Olha quem veio fazer uma visita!"
    ],

    night: [
      "Eita, ainda acordado? KKK",
      "A madrugada chegou! Qual é a boa? 🌙",
      "Insônia ou curiosidade? 👀",
      "Opa! Madrugada produtiva por aí?",
      "Olha só quem apareceu a essa hora!",
      "Ainda tem energia para mais uma descoberta?",
      "Boa madrugada! O que temos?",
      "A essa hora? Agora fiquei curioso KKK",
      "E aí, perdeu o sono ou veio conversar?",
      "O mundo dormindo e você por aqui. 👀",
      "Madrugada combina com perguntas aleatórias!",
      "Opa! Pode falar, ainda estou por aqui.",
      "Mais uma aventura noturna?",
      "Boa noite! Não esquece de descansar também.",
      "E aí! Qual pensamento te trouxe aqui?"
    ]

  },

  // ----------------------------------
  // GENERAL MESSAGES
  // ----------------------------------

  general: [

    "E aí, sumido! Qual é a boa? 👀",
    "Opa! Que temos para hoje?",
    "Falaaa! Como posso te ajudar?",
    "E aí! Bora descobrir alguma coisa interessante?",
    "Olha quem apareceu! 😎",
    "Qual é a boa de hoje?",
    "Hmm... tenho a impressão de que vem uma pergunta interessante por aí.",
    "Chegou com dúvidas ou só veio dar um oi? KKK",
    "Opa, pode mandar! Estou curioso.",
    "Mais um dia, mais uma coisa pra descobrir!",
    "E aí, beleza? No que vamos mexer hoje?",
    "Pode falar, estou todo ouvidos!",
    "Vamos ver o que a gente apronta hoje? 👀",
    "Sua mente não para, né? Qual é a dúvida dessa vez?",
    "Opa! Preparado para uma descoberta inesperada?",
    "Chegou! Qual vai ser a aventura de hoje?",
    "Manda aí, sem medo de perguntar!",
    "E aí, como estão as coisas?",
    "Tenho tempo para uma boa pergunta. E você?",
    "Fala comigo! 😁",

    "Tem alguma coisa que você sempre quis entender?",
    "Qual foi a última coisa interessante que você descobriu?",
    "Às vezes uma pergunta simples rende uma conversa enorme. 👀",
    "Opa! O que está passando pela sua cabeça?",
    "Pode chegar, a curiosidade é sempre bem-vinda!",
    "Será que hoje vamos descobrir alguma coisa inesperada?",
    "Estou pronto! Só falta você mandar a pergunta.",
    "E aí, qual mistério vamos resolver?",
    "Uma dúvida nunca vem sozinha, né? KKK",
    "Vamos transformar essa curiosidade em conhecimento?",
    "Qual assunto despertou sua curiosidade hoje?",
    "Bora explorar uma ideia diferente?",
    "Tem alguma pergunta aleatória guardada aí?",
    "O conhecimento começa com um simples 'e se...'",
    "Opa! Pode perguntar qualquer coisa dentro do nosso universo.",
    "Hoje promete! O que vamos descobrir?",
    "Curiosidade ativada. Pode mandar! 🧠",
    "E aí! Qual assunto vamos desvendar?",
    "Nunca subestime uma pergunta interessante.",
    "Pronto para mais uma conversa?",
    "Manda aquela dúvida que está te incomodando!",
    "Pode ser uma pergunta simples ou algo complicado. Manda aí!",
    "Opa! Vamos aprender alguma coisa sem complicação?",
    "Tem alguma ideia maluca para explorar?",
    "A curiosidade bateu por aí também?",
    "Cheguei! Qual é o assunto?",
    "Vamos ver onde essa conversa vai parar?",
    "E aí! O que você quer descobrir hoje?",
    "Pode começar por qualquer pergunta!",
    "Seu espaço para perguntar, explorar e descobrir. 😁",

    "O universo é enorme e ainda tem muita coisa pra gente descobrir.",
    "Às vezes a explicação é mais interessante do que imaginamos.",
    "E se hoje você descobrir algo que nunca tinha pensado?",
    "Opa! Uma mente curiosa sempre tem espaço por aqui.",
    "Perguntas estranhas também são bem-vindas. Principalmente elas KKK.",
    "Tem alguma coisa que parece não fazer sentido?",
    "Bora dar uma chance para aquela curiosidade?",
    "Qual foi a coisa mais aleatória que você pensou hoje?",
    "Não precisa ter uma pergunta perfeita. Pode começar do seu jeito.",
    "Vamos nessa! Estou curioso para saber o que você tem em mente.",
    "Pode mandar até aquela dúvida que parece boba.",
    "E aí! Preparado para uma conversa interessante?",
    "Opa! Que tal descobrir algo novo?",
    "Aposto que você tem alguma pergunta interessante.",
    "Por aqui, curiosidade não tem hora marcada.",
    "Vamos tirar essa dúvida do caminho?",
    "Tem alguma coisa que você viu e ficou sem entender?",
    "Pode mandar sua teoria, vamos explorar essa ideia!",
    "Às vezes o melhor assunto é aquele que surge do nada.",
    "E aí! Qual vai ser a próxima descoberta?"
  ],

  // ----------------------------------
  // RANDOM MESSAGE SELECTION
  // ----------------------------------

  pick(messages) {
    const available = messages.filter(
      message => !this.history.includes(message)
    );

    const pool = available.length > 0
      ? available
      : messages;

    const selected = pool[
      Math.floor(Math.random() * pool.length)
    ];

    this.history.push(selected);

    if (this.history.length > this.config.antiRepeat) {
      this.history.shift();
    }

    return selected;
  },

  // ----------------------------------
  // MAIN GENERATOR
  // ----------------------------------

  getGreeting(options = {}) {

    const date = options.date || new Date();

    const period = this.getTimePeriod(date);

    const probability = this.config.probabilities[period];

    const useGreeting =
      Math.random() < probability.greeting;

    const category = useGreeting
      ? "greeting"
      : "general";

    const messages = useGreeting
      ? this.greetings[period]
      : this.general;

    const content = this.pick(messages);

    return {
      role: "assistant",
      type: "greeting",
      content,

      metadata: {
        generatedBy: "QuimiGreetings",
        category,
        period,
        timestamp: date.toISOString()
      }
    };
  },

  // ----------------------------------
  // RESET HISTORY
  // ----------------------------------

  resetHistory() {
    this.history = [];
  }

};

export default QuimiGreetings;
