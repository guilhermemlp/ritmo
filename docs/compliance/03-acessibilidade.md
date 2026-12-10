# Ritmo: acessibilidade e leitor de tela

Written for: a pessoa que vai fazer o teste manual com leitor de tela e quem for revisar as correções.

## 1. O que foi feito

Auditoria automática com **axe-core 4.14.1** (WCAG 2.2 A e AA, mais as boas práticas), rodada no Microsoft Edge em modo headless, tema escuro, 1280×900. A auditoria cobre 13 rotas do app com dados de exemplo, e as telas de onboarding e bloqueio.

Resultado antes das correções:

| Rota | Problemas | Gravidade |
|---|---|---|
| Hoje | Contraste do botão "Registrar episódio" (branco sobre bege) | Séria |
| Check-in (manhã e noite) | Mesmo contraste; barra de progresso sem nome; mostrador do sono com alças focáveis dentro de um elemento `role="img"` | Séria |
| Padrões, Tendências | Mesmo contraste; rótulo pequeno (`eyebrow`) dos cartões com 4,39:1 | Séria |
| Histórico | Calendário com `role="grid"` contendo botões diretos (não é uma grade válida) | Crítica |
| Resumo, Ajustes, Lembretes, Privacidade, Dados, Pausa | Mesmo contraste do botão | Séria |
| Onboarding, Bloqueio | Nenhum | — |

## 2. Correções aplicadas

| Problema | Correção | Arquivo |
|---|---|---|
| Botão "Registrar episódio" e "Salvar": texto branco sobre bege no tema escuro (2,27:1) | Texto agora usa `--accent-ink` (escuro no tema escuro: 8,26:1) | `web/src/app/globals.css` (`.btn.warm`, `a.btn.warm`) |
| Mesmo botão no tema claro (4,39:1) | `--sand` do tema claro escurecido de `#B4624A` para `#A2513B` (5,56:1 com branco) | `web/src/app/globals.css` (`:root`) |
| Rótulo mute no tema escuro (4,39:1 sobre o cartão de destaque) | `--mute` do tema escuro de `#82949A` para `#92A6AC` (5,46:1) | `web/src/app/globals.css` (`html[data-theme="dark"]`) |
| Barra de progresso do check-in sem nome | `aria-label="Blocos com registro"` | `web/src/app/(app)/check-in/page.tsx` |
| Calendário do histórico com `role="grid"` sem linhas e células | `role="group"`, com o mesmo `aria-label` | `web/src/app/(app)/historico/page.tsx` |
| Mostrador do sono (interativo) com alças focáveis dentro de `role="img"` | `role="group"` quando o mostrador é interativo; continua `img` nos mostradores de leitura | `web/src/components/ui.tsx` (`dialSvg`) |

Ajustes necessários para a suíte de testes passar:
- `web/src/app/screens-all.test.tsx`: o teste do calendário procura `role="group"`.
- `web/src/lib/utils/platform.test.ts`: as configurações de teste ganharam `autoLockMin`, que o tipo exige (erro de typecheck que já existia).

## 3. Resultado depois das correções

Auditoria completa com espera de 3,5 s por rota, tema escuro:
- **Zerado** em Hoje, Check-in (manhã e noite) e no mostrador do sono.
- **Sobra um alerta de contraste** no botão "Registrar episódio" em algumas rotas.

Esse alerta não reflete a cor final da tela. Verificação direta no navegador, com a página carregada no tema escuro:
- Fundo `#E49A82`, texto `#071413`: **contraste 8,26:1** (passa).
- A mesma medição, rodando o axe na mesma página, retorna sem violação.

O alerta aparece só numa sequência de navegações na mesma aba, enquanto o app troca o tema e anima a transição entre telas (View Transitions). Isso é um artefato do teste automático, e não foi corrigido na paleta.

Contraste do tema claro calculado a partir das cores, não medido na tela: branco sobre `#A2513B` = 5,56:1.

## 4. O que a auditoria automática não cobre

Ferramentas automáticas não cobrem tudo, porque não percebem ordem de leitura, sentido dos textos nem a experiência real. Falta testar na prática:

### Teste com leitor de tela (NVDA, Windows, com Microsoft Edge ou Chrome)

Pré-requisito: NVDA instalado, app aberto em `http://localhost:3000` (build de produção) ou em um endereço HTTPS.

1. **Navegação por títulos.** Pressionar `H` percorre os títulos. Cada tela deve anunciar um título principal claro.
2. **Check-in.** Ouvir o nome de cada bloco, a escala de 5 pontos e o rótulo de cada opção ("Muito abaixo", "Abaixo", "Habitual", "Acima", "Muito acima"). A barra de progresso deve anunciar "Blocos com registro" e o valor.
3. **Mostrador do sono.** Com o foco nas alças, o anúncio deve dizer "Hora de dormir" ou "Hora de acordar" com o valor (por exemplo, "23:30"). As setas devem ajustar o horário.
4. **Histórico.** O calendário deve anunciar "Calendário dos últimos dias" e os dias como botões com o nome da data.
5. **Formulários e modais.** Abrir "Registrar episódio". O foco deve entrar no diálogo, e o nome do diálogo deve ser anunciado. Fechar com `Esc` devolve o foco ao botão de origem.
6. **Lembretes e ajustes.** Os interruptores devem anunciar "ligado" ou "desligado".

### Teste só pelo teclado (sem leitor de tela)

1. `Tab` percorre todos os controles em ordem visual.
2. Nenhum controle some de foco (o contorno de foco deve ser visível).
3. As alças do sono respondem às setas.
4. Em `prefers-reduced-motion`, as animações desaparecem.

### Teste com aumento de fonte

1. Aumentar a escala de fonte no máximo (em Ajustes → Aparência, se for onde ela fica). Conferir que nada corta texto nem sobrepõe botões.

## 5. Como repetir a auditoria automática

O script fica fora do repositório, na pasta de scratch da sessão, e usa o `axe-core` instalado naquela pasta. Para repetir depois de mudanças, é preciso:

1. `npm run build` e `npm start` em `web/` (porta 3100 ou outra).
2. Rodar o script de auditoria apontando para a porta usada.

Se quiser, esse script pode ser movido para o repositório como um teste de regressão, com `axe-core` como dependência de desenvolvimento. Isso é uma decisão a tomar.
