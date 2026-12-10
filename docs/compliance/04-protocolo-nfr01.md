# Ritmo: teste cronometrado do NFR-01 (protocolo)

Written for: quem vai conduzir o teste com 5 pessoas reais. A pessoa que conduz pode ser o desenvolvedor, desde que não influencie as respostas.

## 1. O que está sendo medido

O NFR-01 (features.md) define o tempo máximo de uso:

| Tarefa | Modo essencial | Modo completo |
|---|---|---|
| Check-in da manhã | ≤ 45 s | ≤ 60 s |
| Check-in da noite | ≤ 90 s | ≤ 120 s |
| Cada tela do check-in | ≤ 15 s | ≤ 15 s |
| Cada pergunta | ≤ 2 toques | ≤ 2 toques |
| Registro de episódio, 1 toque | ≤ 5 s | ≤ 5 s |
| Registro de episódio, com detalhes | ≤ 30 s | ≤ 30 s |

O teste mede o tempo real de cada tarefa e conta os toques, para comparar com esses limites.

## 2. Participantes

- **5 pessoas.** Use códigos (P1 a P5). Não registre nomes nem dados pessoais deste teste no repositório.
- Idealmente, pessoas que usariam um app desse tipo. Evite pessoas que conhecem o projeto.
- Antes de começar, explique o que será feito e que a participação é voluntária, que podem parar a qualquer momento, e que o teste não é uma avaliação delas.

## 3. Consentimento e dados

- As tarefas usam **dados de exemplo fictícios**, carregados em Ajustes → Dados, em um aparelho de teste. Os participantes **não registram dados reais de saúde** durante o teste.
- Se um participante quiser registrar algo real, não faça: explique que o teste é só de tempo.
- Não grave áudio nem vídeo sem consentimento escrito à parte.
- Os tempos e toques vão para a planilha da seção 6, com o código do participante. Nenhum dado de saúde.

## 4. Preparação

1. Aparelho de teste (celular de preferência, como o público usaria) com o app instalado como PWA ou aberto no navegador em HTTPS.
2. App novo, sem dados. Passe pelo onboarding (tempo não contado).
3. Carregue os dados de exemplo (Ajustes → Dados → Carregar dados de exemplo), para haver histórico.
4. Deixe o modo do app em **essencial** para as tarefas 1 a 4 e **completo** para as tarefas 5 e 6, conforme a tabela da seção 5. Troque entre uma rodada e outra.
5. Cronômetro: use o do celular do condutor. Comece a contar no primeiro toque do participante e pare no toque de "Salvar".

## 5. Tarefas

Leia para o participante, sem explicar a tela:

| Código | Tarefa (o que pedir) | Modo | Limite |
|---|---|---|---|
| T1 | "Faça o seu check-in da manhã de hoje." | Essencial | 45 s |
| T2 | "Faça o seu check-in da noite de hoje." | Essencial | 90 s |
| T3 | "Faça o seu check-in da manhã, desta vez com o modo completo." | Completo | 60 s |
| T4 | "Faça o seu check-in da noite, no modo completo." | Completo | 120 s |
| T5 | "Registre um episódio: um toque, sem detalhes." | Completo | 5 s |
| T6 | "Registre um episódio com detalhes: o que aconteceu antes e o que você fez." | Completo | 30 s |

Regras:
- O condutor não ajuda, a não ser que o participante peça. Anote quando precisar ajudar.
- Anote qualquer hesitação, erro de toque ou tela que o participante não entendeu.
- Cada tarefa é cronometrada do início até o salvamento. Se a pessoa desistir, anote como "não concluiu".

## 6. Planilha de registro

| Participante | Tarefa | Tempo (s) | Toques | Concluiu? | Limite | Passou? | Observações |
|---|---|---|---|---|---|---|---|
| P1 | T1 | | | | 45 | | |
| P1 | T2 | | | | 90 | | |
| P1 | T3 | | | | 60 | | |
| P1 | T4 | | | | 120 | | |
| P1 | T5 | | | | 5 | | |
| P1 | T6 | | | | 30 | | |
| P2 a P5 | (repetir) | | | | | | |

## 7. Critério de aprovação

- O NFR-01 é cumprido quando **a mediana** de cada tarefa fica dentro do limite. Uma pessoa acima do limite não reprova o app, mas deve ser analisada.
- Para cada tarefa acima do limite, registre a causa provável (tela extra, texto longo, toque a mais) antes de mudar o app.
- O limite de 15 s por tela e de 2 toques por pergunta é checado na observação, tela a tela.

## 8. Depois do teste

1. Apague os dados de exemplo e o aparelho de teste, se ele foi emprestado.
2. Guarde a planilha fora do repositório, ou só com os números e os códigos dos participantes.
3. Registre o resultado em `features.md` §7 (NFR-01 validado com N pessoas, em data) apenas depois de os números estarem fechados.
