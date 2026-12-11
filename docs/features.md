# Ritmo — Requisitos Funcionais e Não Funcionais (features.md)

> Fonte de verdade da fase de planejamento. Derivado de `prompt-mestre.txt`, com ajustes marcados em **Decisões**.
> Produto: **PWA** acessado no navegador (o "website" é o próprio app; não há site institucional separado).

## Pipeline de documentos

| Etapa | Entregável | Entrada | Status |
|---|---|---|---|
| 1. Requisitos | `features.md` (este arquivo) | PROMPT MESTRE | **feito** |
| 2. Protótipo e telas | `prototype/` (mobile + web ≥ 960 px) + `screens.md` | features.md | **feito** (QA de contraste e responsivo concluído) |
| 3. Implementação frontend | `contracts.md` (tipos TS, schema Dexie, cálculos) + `web/` | features.md + telas | **feito**: contrato v2; código completo (lint, tipos, 129 testes e build passando) |
| 4. Implementação backend | Supabase opcional (sync), só após o front estável | contracts.md | **implementado**: conta com e-mail e senha (Ajustes → Conta) que salva tudo sozinha e leva aos outros aparelhos (`backend-contracts.md`) |

Regra: cada etapa só começa quando a anterior estiver aprovada. Mudança de requisito volta a este arquivo primeiro.

Convenções: **[MVP]** primeira entrega · **[F2]** fase 2 · **(A)** assunção a validar · `RF` funcional · `NFR` não funcional.

---

## 1. Visão e princípios

**Objetivo:** monitoramento diário baseado em marcadores transdiagnósticos (sono, energia/humor/ativação, cognição, comportamento/fricção executiva, adesão e eventos de ruptura), capturando tendências, gatilhos e ritmos com a menor carga cognitiva possível.

**Regra de ouro:** registro diário total entre 60 e 90 s; cada tela de pergunta respondida em < 15 s.

**Princípios não negociáveis:** 100% gratuito · local-first (IndexedDB) · privacidade por design · linguagem neutra e não estigmatizante (evitar "sintoma", "doença", "transtorno") · botões grandes, uma pergunta por vez · Modo Pausa obrigatório · interface toda em pt-BR.

**Anti-objetivos:** o app não diagnostica, não alerta clinicamente, não recomenda medicação, não gamifica com culpa (sem streak punitivo).

## 2. Decisões que ajustam o prompt mestre

| # | Decisão | Motivo |
|---|---|---|
| D1 | Dados passivos (passos, tela, mobilidade, sono do sistema) vão para **[F2]** | PWA não tem acesso a esses dados; exigem Capacitor/nativo, que o prompt manda adiar (A) |
| D2 | Lembretes no MVP são "best effort"; push confiável em **[F2]** | Notificações agendadas locais são frágeis na web, sobretudo no iOS |
| D3 | Adicionar backup/restauração JSON e `navigator.storage.persist()` | Local-first pode perder dados (eviction do Safari, troca de aparelho) |
| D4 | Regra de 60–90 s vira NFR medível | Noite tem ~15 itens (~6 s/item) |
| D5 | Adicionar aviso de não-diagnóstico, apoio em crise (CVV 188) e LGPD | Dado de saúde é dado sensível |
| D6 | **Episódio vira evento próprio** (registro rápido, a qualquer hora), separado do check-in. O "Sim/Não + gatilho" da noite passa a ser derivado dos episódios do dia | Padrão de 1 toque de SoberStack/UnLapse; captura estado antes, função e desfecho, que o sim/não perde |
| D7 | **Modo Essencial (padrão) × Modo Completo.** Essencial = pilares originais, ≤ 90 s. Completo = itens extras (RF-34) | Preserva a regra de ouro e deixa o aprofundamento opcional |
| D8 | **PIN/biometria sobe para [MVP]** e entra o **modo discreto** (nome/ícone/notificações neutros) | Conteúdo de episódios é muito mais sensível (decidido por mim; reverter se preferir) |
| D9 | **Resumo para consulta (PDF) sobe para [MVP]**, gerado no aparelho | Padrão do segmento (eMoods, Moody); responde às 4 perguntas de pesquisa (§3.10) |
| D10 | **Sem contador de dias nem "recaída".** Em vez disso, "intervalo entre episódios", descritivo e desligado por padrão | Contador de abstinência (I Am Sober) contradiz o anti-objetivo de não gerar culpa |
| D11 | **Fora de escopo:** comunidade/rede social, filtro de internet, "dinheiro economizado", paywall, conta obrigatória | Comunidade e filtro exigem servidor/nativo e ferem privacidade; o resto não serve ao objetivo |
| D12 | **Fatores personalizáveis** (tags do usuário) substituem as listas fixas de estimulantes e gatilhos | Padrão do Bearable; cada pessoa tem o seu vocabulário |
| D13 | **Check-in em blocos (acordeão)** substitui "uma pergunta por tela" como padrão; o modo uma-por-vez continua como opção. **Escala relativa ao habitual** (muito abaixo · habitual · muito acima) | Menos cansativo; alinhado à faixa habitual das Tendências; "acima/abaixo" descreve intensidade, não valor |
| D14 | **Caderno é o único lugar de escrita.** Episódio não tem campo de anotação; oferece "Escrever sobre isso" que abre o Caderno | Uma fonte só; todos os atalhos levam ao mesmo editor |
| D15 | **Versão web = o mesmo app responsivo**: a partir de 960 px, barra lateral, painéis em colunas, Caderno em dois painéis, atalhos e paleta de comandos | Sem site separado; distribuição a terceiros exige revisão LGPD e de linguagem (§7) |

---

## 3. Requisitos Funcionais

### 3.1 Onboarding
- **RF-01 [MVP]** Onboarding curto (≤ 4 telas) com psicoeducação leve de cada pilar; pulável e reabrível em Configurações.
- **RF-02 [MVP]** Tela de consentimento e privacidade: dados ficam no aparelho; aviso de que o Ritmo não é diagnóstico nem substitui acompanhamento profissional.
- **RF-03 [MVP]** Configuração inicial: horários de lembrete, tema, medicação (usa? horário alvo).

### 3.2 Check-ins (uma pergunta por tela, botões grandes)

**Pilar 1 — Sono (manhã):** hora de dormir · hora de acordar · descanso/necessidade de sono (1–5).
**Pilar 2 — Humor e ativação (manhã, meio do dia, noite):** humor/valência (1–5) · energia (1–5) · agitação/ativação (1–5).
**Pilar 3 — Cognição (noite):** velocidade dos pensamentos (lentos ↔ muito rápidos, 1–5) · ruminação/mente presa (1–5) · dificuldade de concentração (1–5).
**Pilar 4 — Comportamento (noite):** iniciar tarefas (1–5) · concluir o essencial (Sim/Parcial/Não) · iniciativa e quantidade de projetos (menor/normal/maior) · sociabilidade e fala (menos/normal/muito mais) · impulsividade ou compulsão (Sim/Não) → gatilho principal (tédio, frustração, ansiedade, tristeza, busca de estímulo, outro).
**Pilar 5 — Adesão e rupturas (noite):** confirmou medicação (Sim/Não + horário opcional) · estimulantes (cafeína, álcool, nicotina, outros; checklist) · estressor agudo (Sim/Não + tipo opcional).

- **RF-04 [MVP]** **Check-in da Manhã** = Pilar 1 + Pilar 2.
- **RF-05 [MVP]** **Check-in da Noite** = Pilar 2 + 3 + 4 + 5.
- **RF-06 [MVP]** **Check-in do Meio do Dia** (opcional) = só Pilar 2.
- **RF-07 [MVP]** Seletor de hora rápido (sugere último valor/típico), sem teclado.
- **RF-08 [MVP]** Rascunho automático por resposta: sair e retomar sem perder dados; voltar uma pergunta.
- **RF-09 [MVP]** Perguntas condicionais (gatilho só se impulsividade = Sim; horário e tipo opcionais).
- **RF-10 [MVP]** Editar/corrigir registro do dia e de dias anteriores; no máximo um registro por tipo por dia (meio do dia: múltiplos permitidos (A)).
- **RF-11 [MVP]** Tela de conclusão com feedback breve e neutro.

### 3.3 Modo Pausa / Dia de folga
- **RF-12 [MVP]** Ativar pausa por 1 dia ou período; suspende lembretes; dias de pausa aparecem neutros nos gráficos e **não contam** como falha em nenhuma taxa.
- **RF-13 [MVP]** Tela de Pausa acolhedora, com retomada em um toque.

### 3.4 Dashboard e métricas (todas calculadas localmente)
- **RF-14 [MVP]** Resumo do dia: check-ins feitos/pendentes e últimos valores de humor, energia e agitação.
- **RF-15 [MVP]** Gráficos (Recharts): humor × energia × agitação · regularidade do sono · velocidade de pensamento e ruminação · comportamento (conclusão, impulsividade).
- **RF-16 [MVP]** Métricas obrigatórias:
  1. Regularidade do sono (variabilidade de hora de dormir/acordar).
  2. Dissociação entre humor, energia e agitação.
  3. Tendência de velocidade de pensamentos e ruminação.
  4. Taxa de conclusão de atividades.
  5. Frequência de impulsividade/compulsão.
  6. Taxa de adesão medicamentosa.
- **RF-17 [MVP]** Visões semanal e mensal; mínimo de dias de dados antes de exibir tendência (A: 5 dias).
- **RF-18 [MVP]** Textos de métricas descritivos ("sua hora de dormir variou mais esta semana"), nunca diagnósticos ou alarmistas.

### 3.5 Histórico, exportação e dados
- **RF-19 [MVP]** Histórico completo com filtros: período, tipo de check-in, impulsividade, estressor, medicação.
- **RF-20 [MVP]** Exportar CSV: todos os campos, período selecionável, cabeçalhos pt-BR, UTF-8 com BOM.
- **RF-21 [MVP]** Backup e restauração em JSON (D3).
- **RF-22 [MVP]** Apagar todos os dados, com confirmação dupla.

### 3.6 Configurações e notificações
- **RF-23 [MVP]** Lembretes configuráveis (manhã, meio do dia, noite), suaves; permissão pedida só no momento certo.
- **RF-24 [MVP]** Tema claro/escuro/sistema; tamanho de fonte.
- **RF-25 [MVP]** Gerenciar privacidade, modo pausa, medicação e quais estimulantes aparecem na lista.
- **RF-26 [MVP]** Tela "Ajuda e apoio": aviso de não-diagnóstico e contatos de crise (CVV 188) (D5).

### 3.7 PWA
- **RF-27 [MVP]** Instalável (manifest, ícones, splash); 100% offline após a primeira carga.
- **RF-28 [MVP]** Orientação de instalação (especialmente iOS) para melhorar persistência e lembretes.

### 3.7b Extensões v2 (derivadas da pesquisa de apps e das perguntas do §3.10)

Origem de cada item entre colchetes: [Daylio] [Bearable] [eMoods/Moody] [DBT] [SoberStack/UnLapse] [I Am Sober] [Craving Toolkit].

**Registro de episódio**
- **RF-29 [MVP]** Botão fixo "Registrar episódio" em todas as telas principais. 1 toque salva com data/hora e intensidade da urgência (1–5); detalhes são opcionais e podem ser completados depois. [SoberStack/UnLapse]
- **RF-30 [MVP]** Campos do episódio (todos opcionais após a urgência): **como eu estava antes** (multi: cansado, acelerado, irritado, entediado, sozinho, em conflito, ansioso, estímulo à mão, sensação de urgência + fatores próprios); **o que eu buscava** (validação, alívio de tensão, fuga do tédio, conexão, excitação, regular humor/energia, outro); **desfecho** (concluí como queria · interrompi · não consegui concluir); **depois** (alívio, vazio, indiferente, outro). Rótulos neutros, sem "compulsão sexual" na UI.
- **RF-31 [MVP]** O sim/não de impulsividade da noite é pré-preenchido pelos episódios do dia (D6); a pergunta fica só como confirmação.
- **RF-32 [MVP]** Ferramentas do momento, opcionais após registrar: timer de 10 min "deixar o impulso passar", respiração guiada, **minha lista do que ajuda** (escrita pelo usuário) e contato de apoio pessoal. O app não prescreve; só exibe o que a pessoa cadastrou. [DBT/UnLapse]

**Check-ins**
- **RF-33 [MVP]** Escala de humor com **rostos + rótulo textual** e tags opcionais "o que aconteceu" (ex.: trabalho, conflito, solidão, boa notícia) no meio do dia e à noite, para ligar oscilações a eventos. [Daylio]
- **RF-34 [MVP]** **Modo Completo** (D7) adiciona: despertares noturnos (0/1/2/3+) e latência para dormir; **ansiedade** (1–5) como item próprio; **cafeína** em nº de xícaras + horário da última; **exercício** (sim/não + horário); horário real da dose de medicação. [DBT/Bearable]
- **RF-35 [MVP]** Seletor de sono em **relógio 24 h** (arrastar), com sugestão do último valor. [Moody]
- **RF-36 [MVP]** **Pico e vale do dia**: calculados a partir dos check-ins de manhã/meio do dia/noite (sem pergunta extra) e exibidos como faixa no gráfico. [eMoods/Moody]
- **RF-37 [MVP]** **Fatores personalizáveis** (D12): o usuário cria, renomeia e oculta tags para gatilhos, estimulantes e atividades; limite de 30 ativas. [Bearable]

**Análise**
- **RF-38 [MVP]** **Linha de base pessoal** (mediana móvel de 14 dias) para humor, energia, agitação e sono, e contagem de **dias seguidos fora da faixa**. Desvio de 1 slot ligado a um evento/estressor é descrito como pontual; sequência acima de um limiar configurável (padrão 4 dias) é descrita como sustentada. Texto descritivo, sem rótulo clínico (NFR-14).
- **RF-39 [MVP]** Tela **Explorar**: escolher exposição (sono curto, cafeína tarde, exercício, medicação atrasada, estressor, fator próprio) e desfecho (energia, ansiedade, agitação, urgência/episódio) com defasagem 0, 1 ou 2 dias; mostra média com × sem exposição **e o n de cada grupo**. Liberada só com ≥ 21 dias de dados; linguagem "coincidiu com", nunca "causou". [Bearable]
- **RF-40 [MVP]** Painel de episódios: distribuição de "o que eu buscava" × estado (humor/energia/agitação), horário do dia, estado nas 24–48 h anteriores versus dias sem episódio, e desfecho. Mostra "dados insuficientes" abaixo de 5 episódios.
- **RF-41 [MVP]** **Resumo para consulta (PDF)**, gerado no aparelho, com período selecionável: métricas do §3.4, linha do tempo de episódios e as respostas descritivas às 4 perguntas do §3.10. Usuário escolhe o que incluir (episódios podem ficar de fora). CSV continua disponível. [eMoods/Moody]
- **RF-42 [MVP]** "Intervalo entre episódios" (D10): opcional, desligado por padrão, nunca como contagem de sucesso/fracasso.

**Privacidade**
- ~~**RF-43** PIN/biometria com bloqueio automático~~ → removido em 2026-12-11: o acesso aos dados é protegido pela conta (e-mail e senha). [Craving Toolkit]
- **RF-44 [MVP]** Modo discreto: nome e ícone genéricos, notificações com texto neutro, sem prévia de conteúdo na tela de apps recentes quando possível. Sem conta nem login no MVP. [Craving Toolkit]

### 3.7c Check-in em blocos, Caderno e versão web (v3)

- **RF-45 [MVP]** O check-in é a tela **"Como está sendo seu dia?"**: 5 blocos padrão sempre disponíveis (01 Humor · 02 Energia e ativação · 03 Sono · 04 Pensamentos e cognição · 05 Comportamento e sociabilidade), recolhidos, com número, explicação curta e **Abrir**. Um aberto por vez; o da manhã abre em Sono. Não é preciso preencher todos; o que fica em branco não é registrado. (Substitui RF-04/05/06 como fluxo padrão; o "slot" manhã/meio/noite vem do horário.)
- **RF-46 [MVP]** Escala de 5 pontos **relativa ao habitual** ("Muito abaixo · Habitual · Muito acima"), com aviso de que descreve intensidade, não melhor ou pior. Cartão recolhido mostra resumo ("Acima do habitual").
- **RF-47 [MVP]** Cada bloco tem **"Variou bastante"** (onde faz sentido) e **"Detalhes adicionais"** em listas opcionais, com **"Não quero detalhar agora"** como padrão.
- **RF-48 [MVP]** **Blocos opcionais** ("Se quiser olhar mais de perto"): 06 Impulsividade e compulsividade (abre o episódio) · 07 Rotina, medicação e consumo · 08 Ciclo menstrual (desligado por padrão). Ativação em Ajustes → Blocos do check-in.
- **RF-49 [MVP]** Estilo alternativo **"Uma por vez"** (guiado) em Ajustes; rascunho automático nos dois estilos.
- **RF-50 [MVP]** **Caderno**: lista (busca, tags, fixadas, agrupada por mês) + editor com salvamento automático, humor, tags, sugestões de início, fixar e excluir com desfazer. Em ≥ 960 px, dois painéis. **Fora do resumo para consulta** por padrão.
- **RF-51 [MVP]** **Versão web** (≥ 960 px): barra lateral, atalhos `E` episódio · `C` check-in · `N` nova nota · `/` buscar · `Ctrl+K` paleta · `1–5` no modo guiado; folhas viram janelas centrais.
- **RF-53 [MVP]** **Emoções no bloco Humor.** A escala de humor (1–5, relativa ao habitual) continua sendo a avaliação do estado geral do período; acima do habitual não quer dizer melhor, nem abaixo quer dizer pior. Logo abaixo dela, **"Quais emoções você percebeu?"**: seleção múltipla e opcional de emoções específicas, que podem coexistir (ex.: tristeza e irritabilidade; entusiasmo, ansiedade e irritabilidade). Nenhuma combinação é bloqueada por parecer contraditória e nenhuma emoção é obrigatória para concluir o check-in. Lista: Alegria · Entusiasmo · Tranquilidade · Tristeza · Irritabilidade · Raiva · Ansiedade · Medo · Frustração · Culpa · Solidão (Desânimo ficou de fora por se sobrepor à escala de humor e ao bloco Energia). **Ansiedade** fica nos dois lugares, com papéis diferentes e explicados na tela: em Humor, a emoção marcada registra só que ela esteve presente; em Energia e ativação (modo completo), a escala "Intensidade da ansiedade" registra o quanto, comparado ao habitual. No modo essencial só existe a emoção. Guardadas como identificadores estáveis para análises futuras (frequência, coocorrência, combinações, relação temporal com o humor), sem interpretação clínica. Substitui, para novos registros, o detalhe de escolha única "Além do humor predominante, o que mais esteve presente?" (`extra`), que continua guardado e editável nos registros antigos, sem conversão automática.
- **RF-57 [MVP]** **Acompanhar → Relações → Associações.** Como duas informações registradas variaram juntas, dia a dia. Primeira aba de Relações; Explorar e Episódios (antiga Padrões) continuam intactos até a validação. Cálculos em `lib/analysis/stats.ts` (estatística) e `lib/analysis/relations.ts` (mapa das variáveis, valor por dia, pares, texto); tela em `components/acompanhar/Associacoes.tsx`. Etapa 1: fundação estatística e relações 1 a 8 (sono, humor, energia, ansiedade). Etapa 2 (2026-12-11): mais 13 relações sugeridas — pensamentos e comportamento (sono × velocidade dos pensamentos, × dificuldade de concentração, × começar as tarefas; ruminação × ansiedade; fala e socialização × humor) e fatores do dia, comparando dias com e sem (exercício × humor e energia; evento estressante × ansiedade e humor; cafeína × sono, já no dia seguinte, e × ansiedade; impulso ou episódio × energia e agitação). Fatores sim/não: "com" se algum check-in do dia marcou sim, "sem" só se respondeu não; sem resposta fica de fora. Cafeína: marcada = com; lista respondida sem ela (inclusive "Nada") = sem; quantidade e horário ainda não entram. Dois fatores sim/não não se cruzam. Uma relação pode ter defasagem própria (cafeína × sono abre no dia seguinte); escolher qualquer outra relação sugerida volta ao mesmo dia. Impulso ou episódio junta duas fontes por presença no dia, sem contar duas vezes: "com" se o check-in marcou sim ou há episódio registrado nesse dia (data em que ocorreu); "sem" só se o check-in respondeu não e não há episódio; registrar um episódio não altera o check-in. Quando há dados mas não dois grupos com 5 dias ou mais, o selo é "Sem comparação" (não "Dados insuficientes"). Os grupos de relações sugeridas começam recolhidos, com o da relação escolhida aberto. Comparação de períodos, matriz e calendário ficam para as próximas etapas; clareza mental, alimentação e interações sociais dependem de campos que não existem.
  - **Inventário dos campos** (caminho em `CheckIn.answers`): humor `mood.value` (1–5 relativo); emoções `mood.emotions[]` (nominal); oscilação `mood.varied` (só grava sim); direção `mood.course` (nominal, valores mudaram no RF-55); energia, agitação `energy.energy`, `energy.agitation` (1–5); ansiedade `energy.anxiety` (1–5, só modo completo); sono `sleep.bedtime` + `sleep.wakeTime` (horas); descanso `sleep.rest` (1–5 absoluto); o que marcou a noite `sleep.quality` (nominal); despertares `sleep.awakenings` (ordinal, só completo); velocidade, ruminação, dificuldade de concentração `cognition.speed`, `.rumination`, `.focus` (1–5); começar tarefas `behavior.initiation` (1–5, mais alto = mais fácil); socialização, iniciativa `behavior.sociability`, `.initiative` (1–5); conclusão `behavior.completion` (não/em parte/sim); impulso `impulsivity.had` (sim/não, bloco opcional); episódios (tabela própria, urgência 1–5 e horário); cafeína `routine.substances` contém "Cafeína", xícaras e última dose (só completo); exercício `routine.exercised` (sim/não, só completo); estressor `routine.stressor` (sim/não); marcadores `routine.tags[]`; ciclo `cycle.phase`, `cycle.sensations[]` (nominal). Legados (`mood.extra`, `energy.combo`, valores antigos de `course` e `cognition.main`) ficam fora das relações.
  - **Matriz de compatibilidade.** *Disponível* (os dois campos existem em todos os modos): sono (h) × humor, × energia; descanso × energia; o que marcou a noite × humor; humor × energia, × agitação; sono × dificuldade de concentração, × começar tarefas; ruminação, velocidade, socialização × humor/energia; estressor × humor. *Parcialmente disponível* (dado existe, com limite de modo, escala ou histórico): tudo com ansiedade, exercício, xícaras de café e despertares (só modo completo); energia/agitação × impulso (só presença, sem intensidade, bloco opcional); cafeína × sono (presença; a noite seguinte fica no registro do dia seguinte); ciclo (bloco opcional, sem intensidade); oscilação (não marcado é ambíguo, não é "não oscilou"); direção do humor (valores antigos e novos não se misturam). *Não disponível* (exigiria mudar o check-in): clareza mental, sobrecarga mental, evitação social, alimentação, intensidade da impulsividade e da compulsividade, intensidade de sintomas do ciclo, classificação de emoções em positivas e negativas.
  - **Valor por dia.** Escalas: mediana dos check-ins do dia. Campos do bloco Sono (horas, descanso, o que marcou a noite): o primeiro check-in do dia que respondeu (manhã, meio do dia, noite). Categorias ficam categorias. Sem resposta não forma par (não vira zero). Dias de folga ficam fora.
  - **Correspondência temporal.** A data é a data local gravada no aparelho; não é reconvertida. O sono registrado em D é a noite que terminou em D, então "mesmo dia" já liga a noite ao dia seguinte a ela. "Dia seguinte": X em D com Y em D+1, os dois dentro do período.
  - **Métodos.** Duas escalas (ou escala e horas): ρ de Spearman com postos médios para empates. Categoria × escala: Mann-Whitney com delta de Cliff (2 grupos) ou Kruskal-Wallis com épsilon² e correção de empates (3 ou mais); categorias com menos de 5 dias ficam fora. Pearson não é oferecido (escalas ordinais). Intervalo de 95% por bootstrap em blocos móveis (bloco de ⌈n^⅓⌉ dias, mínimo 3; 1.000 reamostras; semente fixa, então os mesmos dados dão o mesmo intervalo); sem intervalo se mais de 5% das reamostras não tiverem valor. Sem valor-p (dias dependentes deixariam o p otimista). Exploratório e sem correção para múltiplas comparações: a lista de relações é fixa e não é ordenada pelos resultados.
  - **Quantidade de dados** (critérios de uso, não garantias): menos de 10 pares, só o aviso; de 10 a 19, só o gráfico; a partir de 20, coeficiente e intervalo ("estimativa exploratória"); a partir de 30, "mais dados para descrever". Sem coeficiente quando uma variável não varia; aviso quando um valor ocupa mais de 80% de uma variável.
  - **Texto.** Intensidade: |ρ| < 0,1 praticamente nenhuma, < 0,3 fraca, < 0,5 moderada, acima forte; delta de Cliff 0,147/0,33/0,474; épsilon² 0,01/0,08/0,26. Frases só descritivas ("apareceram junto com", "foram seguidos de"); quando o intervalo inclui zero, não afirma direção: começa por "não ficou clara uma associação" e só depois dá a estimativa (no épsilon², intervalo começando abaixo de 0,01 recebe a ressalva de que os dados também são compatíveis com nenhuma diferença). Associações fortes não são apresentadas como descobertas: o texto continua descritivo. Aviso fixo: "Estas análises mostram associações observadas nos seus registros. Elas não demonstram causalidade nem substituem avaliação profissional."
  - **Gráficos.** Dispersão (pontos espalhados de forma fixa nas escalas discretas; linha tracejada com a mediana de Y por faixa de X, só a partir de 20 pares) e faixas por grupo (pontos, mediana e caixa com 10 dias ou mais). Teclado, abrir o dia, "Ver em tabela", "Como cada informação foi medida" e "Como ler este resultado".
- **RF-56 [MVP]** **Acompanhar (fase 1).** Área para ver a evolução ao longo do tempo, separada do Histórico (que é para consultar e editar cada registro). Junta as antigas Tendências e Padrões (`/tendencias` e `/padroes` redirecionam). Navegação: barra lateral "Agora: Hoje · Ao longo do tempo: Acompanhar, Histórico · Registros: Caderno, Resumo"; no celular, Hoje · Acompanhar · ＋ · Histórico · Caderno. Seções: **Visão geral**, **Dimensões** e **Relações** (Comparar períodos, Qualidade dos dados e padrão habitual com mediana ficam para a fase 2; correlações e comparação por contexto, para a fase 3). Período: 7, 14, 30, 90 dias ou personalizado (até 366 dias, terminando no máximo hoje), guardado na URL junto com a seção. Tudo é calculado no aparelho a partir dos registros gravados (`lib/analysis`), sem serviço externo; muda sozinho quando um check-in é salvo, editado, excluído ou sincronizado.
  - **Regras dos dados.** Entram check-ins com pelo menos um bloco respondido (rascunhos salvos inclusive). Dias de folga (pausa) ficam fora de tudo. Ausência nunca vira zero: dia sem resposta é lacuna. Vários check-ins no mesmo dia: a série diária usa a mediana (decisão de 2026-12-11, igual às Relações); distribuições e medianas usam cada check-in. Escalas ficam na escala original (1 a 5; descanso ao acordar é absoluto; duração do sono em horas, atravessando a meia-noite).
  - **Fórmulas.** Cobertura = dias com registro ÷ (dias do período − dias de folga). Emoções: % = check-ins com a emoção ÷ check-ins com o bloco Humor respondido (pode somar mais de 100%; frequência não é intensidade). Distribuição do humor: contagem de cada nível 1–5 ÷ check-ins que responderam. Comparação com o período anterior (mesmo número de dias, terminando na véspera): diferença simples de check-ins e de dias com registro, só quando cada período tem pelo menos 3 dias com registro.
  - **Suficiência** (critério fixo, não é porcentagem de confiança): *Sem dados* (0 observações); *Poucas observações* (menos de 7); *Cobertura parcial* (7 ou mais, mas em menos da metade dos dias do período); *Suficiente para descrever* (descreve o período, não permite conclusões).
  - **Gráficos.** Uma série por gráfico, na cor de destaque (a paleta da marca não passa no teste de várias séries juntas; dimensões diferentes ficam em gráficos separados, sem comparar alturas). Linha que não liga dias com lacuna, traço no eixo para dia sem registro, eixo na escala inteira. Toque, mouse ou setas mostram o dia; toque/Enter abre o dia no Histórico; cada gráfico tem "Ver em tabela". Barras com contagem e percentual em texto. Estados vazios: sem nenhum registro, período sem registros, poucos registros, dimensão sem dados, nenhuma emoção marcada.
  - **Campos que ainda não aparecem** (fase 2): oscilação e direção, qualidade do sono e despertares, aprofundamento de cognição, conclusão, rotina e ciclo. Valores antigos que saíram das listas no RF-55 aparecerão como "registro anterior", sem conversão.
- **RF-55 [MVP]** **Check-in sem perguntas repetidas.** Cada campo tem uma função: escalas medem intensidade relativa ao habitual; seleções múltiplas registram o que coexiste; seleções únicas registram o predominante; o **Aprofundamento opcional** (antes "Detalhes adicionais") só traz o que as escalas não medem. Revisão de 2026-12-11: **Humor** — o chip "Variou bastante" registra a oscilação e o aprofundamento só a direção, em termos neutros ("Subiu/Baixou ao longo do dia"; saíram "Estável", "Oscilou" e "Piorou/Melhorou"). **Energia** — saiu a combinação energia × agitação (deriva das duas escalas); a direção fica com "Caiu à tarde / Aumentou à noite". **Sono** — "O que mais marcou a noite?"; no modo completo sai "Acordei várias vezes" (coberto pelo número de despertares); "Dormi pouco sem sentir necessidade de mais" fica. **Cognição** — a escala passa a "Ruminação (voltar ao que já aconteceu)" e o aprofundamento só oferece Preocupação e Mente vazia (as demais opções repetiam as escalas). Comportamento, Impulsividade, Rotina e Ciclo não tinham redundância de perguntas e não mudaram. **Marcador "Solidão"** em "O que marcou o dia?" passa a aparecer como **"Fiquei sozinho(a)"**: é a circunstância (passar parte do dia sem companhia); o sentimento é a emoção Solidão, em Humor. Só muda o rótulo mostrado: o texto salvo nos registros e o id do fator padrão (`padrao-tag-solidao`) continuam "Solidão", para não duplicar a lista entre aparelhos nem separar registros antigos dos novos. O CSV exporta também o aprofundamento, em colunas no fim do arquivo. Registros antigos: nenhum campo foi renomeado ou convertido; a pergunta ou o valor que saiu da lista continua aparecendo e editável no registro que o tem.
- **RF-54 [MVP]** **Editar pelo Histórico.** Tocar num dia do calendário abre tudo o que foi registrado nele, e cada registro pode ser aberto, editado e excluído: check-in ("Editar" abre o mesmo check-in daquela data e período; excluir pela lixeira, com desfazer; editar um check-in concluído não troca o tempo que ele levou), episódio (abre a folha de registro preenchida, com "Salvar alterações" e "Excluir episódio", com desfazer) e nota do Caderno (abre o editor; a seta volta ao dia). "Escrever uma nota" a partir de um dia cria a nota com a data desse dia. O calendário marca com um ponto os dias com episódio e com um anel os dias com nota. Datas futuras não são editáveis.
- **RF-52 [MVP]** Acessibilidade verificada: contraste ≥ 4,5:1 nos temas claro e escuro, alvos de toque ≥ 44 px (exceções registradas: células do calendário e segmentos, 40 px).

### 3.8 Fase 2 (não implementar agora)
- **RF-F2-01** Dados passivos via Capacitor (passos, tempo de tela/desbloqueios noturnos, mobilidade, sono do sistema) com permissão explícita e opt-out.
- **RF-F2-02** Sync opcional com Supabase (free tier), com criptografia no cliente.
- **RF-F2-03** Push confiável; compartilhamento direto do relatório com profissional (o PDF local já está no MVP, RF-41).
- **RF-F2-04** ~~PIN/biometria~~ → movido para [MVP] (RF-43, D8).
- **RF-F2-05** Importação de sono/passos de Apple Health, Health Connect ou Fitbit (equivalente ao Bearable) via Capacitor, junto com RF-F2-01.
- **RF-F2-06** Insights com mais estatística (defasagens maiores, ajuste por sono) quando houver ≥ 90 dias de dados.

---

### 3.10 Perguntas de pesquisa que o app deve ajudar a responder

| # | Pergunta | Onde o app responde |
|---|---|---|
| P1 | Quais sinais (sono, energia, irritabilidade, tédio, solidão, conflito, estímulos, urgência) antecedem os episódios mais intensos? | RF-30, RF-40 |
| P2 | A busca de validação e a dificuldade de concluir têm a mesma função em todos os episódios ou variam com o estado emocional? | RF-30 (buscava, desfecho), RF-40 |
| P3 | Quais mudanças de humor/energia são sustentadas por dias e quais são reações situacionais curtas? | RF-33, RF-36, RF-38 |
| P4 | Como sono fragmentado, cafeína, medicações, exercício e estresse se relacionam no tempo com energia, ansiedade e impulsividade? | RF-34, RF-39 |

O app descreve padrões; **não responde** as perguntas de forma conclusiva nem sugere causa. A interpretação fica com a pessoa e o profissional (NFR-14).

---

## 4. Requisitos Não Funcionais

| ID | Categoria | Requisito |
|---|---|---|
| NFR-01 | Tempo de uso | **Modo Essencial:** manhã ≤ 45 s · noite ≤ 90 s · ≤ 15 s por tela · ≤ 2 toques por pergunta. **Modo Completo:** manhã ≤ 60 s · noite ≤ 120 s (A). Registro de episódio: 1 toque ≤ 5 s; com detalhes ≤ 30 s. Validar com teste cronometrado (A: 5 pessoas). |
| NFR-15 | Privacidade reforçada | Episódios ficam fora de logs, de notificações e de qualquer texto de prévia; PDF e CSV gerados localmente; episódios excluíveis individualmente e omitíveis do relatório. |
| NFR-16 | Rigor estatístico | Toda comparação do Explorar e do painel de episódios exibe n, mínimo de dados e aviso de que correlação não é causa; nenhum teste de significância apresentado como conclusão. |
| NFR-02 | Privacidade / LGPD | Local-first; zero telemetria com dado pessoal; nenhum terceiro recebe respostas; consentimento explícito para coleta passiva futura; exportar e apagar a qualquer momento. |
| NFR-03 | Segurança | CSP estrita, sem scripts de terceiros, dependências auditadas (`npm audit`). |
| NFR-04 | Custo | 100% gratuito (Vercel Hobby); sem backend no MVP. |
| NFR-05 | Confiabilidade offline | Gravação por pergunta (sem perda em fechamento abrupto); migrações Dexie versionadas; `storage.persist()`. |
| NFR-06 | Desempenho técnico | LCP < 2,5 s em 4G médio; JS inicial < 200 KB gz por rota; Lighthouse ≥ 90 em Performance, PWA, Acessibilidade e Boas Práticas. |
| NFR-07 | Acessibilidade | WCAG 2.2 AA; alvos de toque ≥ 48 px; contraste ≥ 4,5:1; teclado e leitor de tela; escalas 1–5 com rótulo textual (não só cor/número); respeita `prefers-reduced-motion`. |
| NFR-08 | Linguagem | pt-BR; tom neutro e empático; vocabulário proibido verificado por lint de strings; sem culpa. |
| NFR-09 | Compatibilidade | Chrome/Edge/Safari/Firefox atuais; Android 10+; iOS 16.4+; mobile-first, responsivo até desktop. |
| NFR-10 | Manutenibilidade | TypeScript estrito; cálculos como funções puras em `/lib/calculations` com testes (Vitest); estrutura de pastas do prompt; camada de abstração de plataforma para facilitar Capacitor. |
| NFR-11 | Precisão das métricas | Cada métrica com definição documentada, janela, tratamento de dias ausentes/pausa e mínimo de amostras. |
| NFR-12 | Erros | Mensagens amigáveis; logs nunca saem do dispositivo. |
| NFR-13 | Documentação | README (setup, deploy, decisões), schema Dexie documentado, lista de decisões. |
| NFR-14 | Segurança clínica | Nenhum diagnóstico, alerta clínico ou recomendação de medicação; textos revisados para esse limite. |

---

## 5. Modelo de dados (rascunho; detalhado depois em `contracts.md`)

- **CheckIn**: `id`, `date` (YYYY-MM-DD local), `type` (morning|midday|evening), `createdAt`, `updatedAt`, `status` (draft|complete), `answers` por pilar.
- **Sleep** (manhã): `bedtime`, `wakeTime`, `restScore 1–5`.
- **Mood** (todos): `valence`, `energy`, `agitation` (1–5).
- **Cognition** (noite): `thoughtSpeed`, `rumination`, `focusDifficulty` (1–5).
- **Behavior** (noite): `taskInitiation`, `taskCompletion`, `initiative`, `sociability`, `impulsivity` + `impulsivityTrigger`.
- **Adherence** (noite): `medTaken`, `medTime?`, `stimulants[]`, `acuteStressor`, `stressorType?`.
- **Extensões v2 no CheckIn** (Modo Completo): `awakenings`, `sleepLatency`, `anxiety`, `caffeineCups`, `lastCaffeineTime`, `exercised`, `exerciseTime`, `eventTags[]`.
- **Episode** (evento próprio): `id`, `occurredAt`, `urgency 1–5`, `beforeStates[]`, `sought?`, `outcome?`, `after?`, `note?`, `helpedWith[]`.
- **Factor** (tag do usuário): `id`, `kind` (trigger|substance|activity), `label`, `active`.
- **CopingItem**: `id`, `label` (lista pessoal "o que ajuda"), `supportContact?`.
- **Settings** acrescenta: modo (essencial|completo), PIN/biometria, modo discreto, limiar de sequência, "intervalo entre episódios" on/off.
- **PauseRange**: `startDate`, `endDate?`.
- **Settings**: lembretes, tema, fonte, medicação, itens de estimulantes, onboarding concluído.

## 6. Critérios de aceite do MVP

1. Check-in da noite completo em ≤ 90 s no teste cronometrado.
2. Funciona offline e sobrevive a recarregar/fechar no meio do check-in.
3. Todas as 6 métricas calculadas, com testes, ignorando dias de pausa.
4. CSV e JSON abrem corretamente (Excel/Sheets) e o JSON restaura sem perda.
5. Lighthouse ≥ 90 nas 4 categorias; instalável em Android e iOS.
6. Nenhuma ocorrência de termos proibidos na UI; nenhuma requisição externa com dados do usuário.
7. Episódio registrado com 1 toque em ≤ 5 s a partir de qualquer tela; detalhes completáveis depois.
8. Modo Essencial mantém os limites de tempo originais; Modo Completo cumpre o NFR-01 revisado.
9. Explorar e painel de episódios mostram n e bloqueiam análise abaixo dos mínimos (21 dias / 5 episódios).
10. PDF gerado offline, com opção de omitir episódios; app protegido por PIN/biometria e com modo discreto.

**Medição em 2026-12-10** (build de produção local, `next start`):
- NFR-06 tamanho: JS inicial de 103 a 167 KB por rota (limite 200 KB). ✔
- NFR-06 LCP: 942 ms em `/onboarding` com Slow 4G e CPU 4x, viewport 390 px. ✔ Ressalva: servidor local, sem a latência real de rede.
- Critério 5 (Lighthouse, mobile, `/onboarding`): Acessibilidade 100, Boas Práticas 100, SEO 100. Desempenho medido pelo trace acima. A categoria PWA não existe mais no Lighthouse atual; a instalação em Android e iOS continua pendente de teste em aparelho.
- Critério 6: nenhuma requisição externa no carregamento (15 requisições, todas para a própria origem).
- Telas internas com 35 dias de dados de exemplo (Lighthouse snapshot, mobile): Hoje, Check-in, Tendências, Padrões (Episódios e Explorar), Histórico, dia do Histórico, Caderno, Resumo, Ajustes, Ajustes → Aparência e Pausa, todas com 100 em Acessibilidade, Boas Práticas e SEO. Tendências começou com 94: o seletor de período era um `tablist` sem abas. Corrigido com o componente `Seg` (`radiogroup` + `aria-checked`), aplicado aos 7 seletores de opção; os 2 de navegação ganharam `aria-current`.
- Não medido: teste cronometrado com pessoas (NFR-01), leitor de tela de verdade e instalação em aparelho.
- Achado e corrigido: `web/` não tinha configuração de ESLint, então o lint nunca rodava. Agora há `eslint.config.mjs` (`next/core-web-vitals` + `next/typescript`) e `npm run lint`. Os 7 apontamentos foram corrigidos; o principal era um link do check-in que recarregava a página inteira.

## 7. Distribuição a terceiros (decidido: o app será distribuído)

Pendentes antes de qualquer lançamento público:
1. **Revisão jurídica LGPD** (dado de saúde é dado sensível): política de privacidade e termos de uso como telas do app.
2. **Revisão da linguagem por profissional de saúde mental**: todos os textos de bloco, opções de detalhe e do bloco de ciclo.
3. **Texto de privacidade exato** sobre o que fica no aparelho (episódios e Caderno são conteúdo sensível).
4. Teste cronometrado do NFR-01 com pessoas reais e teste com leitor de tela.
5. Decidir se as notas podem entrar no resumo por escolha explícita (hoje: nunca).

## 8. Pontos em aberto (histórico, anteriores à etapa 2)

1. Confirmar mover dados passivos para [F2] (D1). Recomendado: sim.
2. ~~PIN/biometria~~ → decidido no MVP (D8); confirmar.
3. Uso pessoal ou distribuição a terceiros? Se terceiros: revisão jurídica LGPD e revisão de linguagem por profissional de saúde mental.
4. Relatório PDF para consulta: MVP ou [F2]? Recomendado: [F2].
5. Meio do dia: múltiplos registros por dia ou apenas um?
