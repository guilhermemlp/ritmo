/**
 * Todo texto de interface do Ritmo (docs/contracts.md §9). Tom neutro e acolhedor:
 * sem diagnóstico, sem culpa, sem contagem de dias. `npm test` faz o lint de vocabulário.
 */
import type { EmotionId } from '@/types';

export const COPY = {
  app: { name: 'Ritmo', discreetName: 'Notas', tagline: 'Um minuto por dia para conhecer o seu ritmo.' },
  nav: { today: 'Hoje', track: 'Acompanhar', history: 'Histórico', notebook: 'Caderno', summary: 'Resumo para consulta', settings: 'Ajustes' },
  greet: { night: 'Boa madrugada', morning: 'Bom dia', afternoon: 'Boa tarde', evening: 'Boa noite' },
  home: {
    checkInMorning: 'Check-in da manhã', checkInMidday: 'Check-in do meio do dia', checkInEvening: 'Check-in da noite',
    done: 'Registro concluído. Você pode ajustar se quiser.',
    draft: 'Você parou no meio. Quer continuar de onde parou?',
    paused: 'Você está em pausa. Sem cobranças.',
    start: 'Começar', continue: 'Continuar', registerEpisode: 'Registrar episódio',
  },
  checkIn: {
    title: 'Como está sendo seu dia?',
    subtitle: 'Os cinco blocos padrão ficam sempre disponíveis. Não é necessário preencher todos.',
    optionalTitle: 'Se quiser olhar mais de perto',
    optionalSubtitle: 'Os blocos que você ativou aparecem abaixo. Preencha apenas os que fizerem sentido neste dia.',
    open: 'Abrir', close: 'Fechar', save: 'Salvar check-in', hint: 'Toque em um ponto para registrar',
    varied: 'Variou bastante', details: 'Aprofundamento opcional', noDetail: 'Não quero detalhar agora',
    progress: (n: number, m: number): string => `${n} de ${m} blocos com registro`,
    draftSaved: 'Rascunho salvo. Você retoma de onde parou.',
    saved: 'Registro salvo',
    deleted: 'Check-in excluído.', undo: 'Desfazer', remove: 'Excluir este check-in',
  },
  /**
   * Ansiedade aparece em dois lugares, com papéis diferentes: em Humor, a emoção marcada diz só que ela
   * esteve presente; em Energia e ativação (modo completo), a escala diz o quanto, comparado ao habitual.
   */
  anxiety: {
    scaleLabel: 'Intensidade da ansiedade',
    scaleNote: 'Quanto ela pesou, comparado ao seu habitual. Em Humor, marcar Ansiedade registra só que ela esteve presente.',
  },
  /** Emoções do bloco Humor, na ordem da tela. O id é o que fica salvo; o rótulo pode mudar. */
  emotions: {
    question: 'Quais emoções você percebeu?',
    hint: 'Marque quantas quiser. Emoções diferentes podem aparecer ao mesmo tempo.',
    list: [
      ['joy', 'Alegria'], ['enthusiasm', 'Entusiasmo'], ['calm', 'Tranquilidade'], ['sadness', 'Tristeza'],
      ['irritability', 'Irritabilidade'], ['anger', 'Raiva'], ['anxiety', 'Ansiedade'], ['fear', 'Medo'],
      ['frustration', 'Frustração'], ['guilt', 'Culpa'], ['loneliness', 'Solidão'],
    ] as const satisfies readonly (readonly [EmotionId, string])[],
  },
  scale: { labels: ['Muito abaixo', 'Abaixo', 'Habitual', 'Acima', 'Muito acima'] as const, usual: 'Habitual', aboveUsual: 'do habitual' },
  blocks: {
    mood: { n: 1, title: 'Humor', description: 'Acima ou abaixo do habitual descreve intensidade, não significa necessariamente melhor ou pior. Emoções diferentes, como tristeza e irritabilidade, podem coexistir: marque as que perceber.' },
    energy: { n: 2, title: 'Energia e ativação', description: 'Energia, agitação e atividade não são a mesma coisa. Você pode ter muita energia sem inquietação, ou sentir agitação mesmo estando cansada.' },
    sleep: { n: 3, title: 'Sono', description: 'A avaliação geral não substitui duração e descanso. No aprofundamento, diferencie dormir pouco por dificuldade para dormir de dormir pouco sem sentir necessidade de continuar dormindo.' },
    cognition: { n: 4, title: 'Pensamentos e cognição', description: 'Pensamentos rápidos, ruminação (voltar ao que já aconteceu), preocupação (com o que vem pela frente) e dificuldade de concentração são experiências diferentes. Cada escala mede uma delas; a preocupação fica no aprofundamento.' },
    behavior: { n: 5, title: 'Comportamento e sociabilidade', description: 'Interagir mais não significa necessariamente agir por impulso. Observe separadamente fala, iniciativa e capacidade de concluir o essencial.' },
    impulsivity: { n: 6, title: 'Impulsividade e compulsividade', description: 'Registre se houve um impulso ou episódio. O detalhe de cada um fica no registro de episódio.' },
    routine: { n: 7, title: 'Rotina, medicação e consumo', description: 'Medicação, cafeína, exercício e eventos estressantes ajudam a entender o que anda junto com a sua energia.' },
    cycle: { n: 8, title: 'Ciclo menstrual', description: 'Opcional. Ajuda a ver se o ciclo acompanha mudanças de sono, humor e energia.' },
  },
  analysis: {
    gathering: 'Ainda juntando dados',
    disclaimer: 'Descrições do que foi registrado. Coincidência não é causa.',
    notDiagnosis: 'O Ritmo é um diário de acompanhamento. Não faz diagnóstico nem substitui profissionais de saúde.',
  },
  notebook: {
    empty: 'Seu caderno está vazio. Escreva do jeito que vier.',
    private: 'Um espaço só seu. Fica fora do resumo para consulta.',
    write: 'Escrever', saved: 'Salvo', deleted: 'Nota excluída.', undo: 'Desfazer',
  },
  privacy: {
    local: 'Seus dados ficam só neste aparelho. Nada é enviado para a internet.',
    synced: 'Seus dados ficam neste aparelho e salvos na sua conta.',
    reminderNeutral: 'Você tem um lembrete.' },
  reminders: {
    // Sem servidor de push: o aviso só sai com o app aberto (aba ou app instalado em uso).
    limits: 'Os lembretes só aparecem se o Ritmo estiver aberto no horário, em uma aba ou no app instalado. Com o app fechado, ou com o aparelho economizando bateria, eles não chegam. Instalar o app não muda isso.',
  },
  reminder: { morning: 'Hora do check-in da manhã.', midday: 'Hora de um registro rápido.', evening: 'Hora do check-in da noite.' },
  help: { support: 'Se você está em sofrimento, o CVV atende 24 horas, de graça, pelo 188.', crisisLine: 'Em crise, ligue para o 188.' },
} as const;

export type Copy = typeof COPY;

const EMOTION_LABEL: Record<string, string> = Object.fromEntries(COPY.emotions.list);
/** Rótulos das emoções salvas, na ordem em que foram marcadas. Ids desconhecidos (de versões futuras) ficam de fora. */
export const emotionLabels = (ids: readonly string[] | undefined): string[] =>
  (ids ?? []).map((id) => EMOTION_LABEL[id]).filter((l): l is string => !!l);

/**
 * Marcadores do dia ("O que marcou o dia?") cujo texto salvo difere do que a tela mostra.
 * O texto salvo é o identificador: está nos check-ins, nas notas e no id do fator padrão
 * (`padrao-tag-solidao`), por isso não muda. "Solidão" aqui é a circunstância (passar parte do
 * dia sem companhia); o sentimento é a emoção Solidão, no bloco Humor (RF-55).
 */
const TAG_LABEL: Record<string, string> = { 'Solidão': 'Fiquei sozinho(a)' };
export const tagLabel = (saved: string): string => TAG_LABEL[saved] ?? saved;
