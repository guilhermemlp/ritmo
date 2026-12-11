# Ritmo — Telas e Fluxos (screens.md)

> Etapa 2 (v3). Entrada: `features.md`. Saída: inventário de telas, fluxos e estados que o `prototype/` demonstra e o `contracts.md` formaliza.
> Referência executável: abrir `prototype/index.html`. Em ≥ 960 px é a **versão web**; abaixo disso, a versão celular.

## 1. Princípios de UI

Poucos toques · nada obrigatório · escala **relativa ao habitual** · tom neutro (sem "sintoma", "falha", "streak") · um único lugar de escrita (Caderno) · contraste AA nos dois temas · alvos ≥ 44 px · `prefers-reduced-motion` respeitado · cor com função: **teal** escala/ação, **índigo** noite/sono, **âmbar** dia/energia, **terracota** episódios (nunca vermelho alarmista).
Detalhe memorável: o **anel de 24 h** (Home: sono + check-ins + hora atual; Check-in: seletor de sono arrastável).

## 2. Mapa de navegação

```
Primeira abertura ─► Introdução (4) ─► Privacidade ─► Ajuste inicial ─► HOJE
Celular: barra inferior  Hoje · Acompanhar · [＋ Episódio] · Histórico · Caderno
Web:     barra lateral   Registrar episódio · Fazer check-in │ Agora: Hoje │ Ao longo do tempo: Acompanhar · Histórico │ Registros: Caderno · Resumo │ Buscar · Ajustes

HOJE ─┬─► Check-in (blocos) ─► Conclusão ─┬─► Escrever uma nota ─► CADERNO
      ├─► Episódio (folha) ─► Ferramentas do momento (respirar · deixar passar 10 min · minha lista · contato) ─► Escrever sobre isso ─► CADERNO
      ├─► Acompanhar (Visão geral | Dimensões | Relações) ─► Dia · Histórico (Dias | Caderno) ─► Dia
      ├─► Resumo para consulta (PDF) · Ajustes · Pausa
```

## 3. Inventário de telas

| Tela | Conteúdo | Requisitos |
|---|---|---|
| Introdução (4) · Privacidade · Ajuste inicial | Psicoeducação curta; dados só no aparelho; modo Essencial/Completo, medicação, modo discreto | RF-01–03, RF-43/44 |
| **Hoje** | Saudação, anel de 24 h, próximo check-in (rascunho/concluído/pausa), humor-energia-agitação com minigráfico, "para observar", cartão do Caderno, atalhos | RF-14 |
| **Check-in em blocos** | "Como está sendo seu dia?"; 5 blocos padrão + opcionais; rodapé fixo com progresso e **Salvar** | RF-45–49 |
| Conclusão | Tempo gasto, pico e vale do dia, "Escrever uma nota" | RF-11, RF-36 |
| **Episódio (folha)** | Urgência 1–5 + quando; **Salvar** (1 toque) ou **Adicionar detalhes** (antes, buscava, desfecho, depois); depois: ferramentas do momento | RF-29–32 |
| **Acompanhar · Visão geral** | Período 7/14/30/90/personalizado; check-ins, dias com registro, cobertura, dimensões com dados (e diferença para o período anterior); variação do humor (abre o dia); emoções mais registradas; distribuição do humor | RF-56 |
| **Acompanhar · Dimensões** | Um gráfico por escala com dados (escolha quais ver), observações, mediana e suficiência; abaixo, a antiga Tendências: faixa habitual, "Sustentado ou pontual?", sono, pensamentos, números | RF-56, RF-15–18 |
| **Acompanhar · Relações** | Associações (relações sugeridas e escolha livre entre pares compatíveis; mesmo dia ou dia seguinte; dispersão ou faixas por grupo; ρ/efeito, N, intervalo, dados ausentes, como foi medido) e a antiga Padrões, no período escolhido: Explorar e Episódios | RF-57, RF-56, RF-39/40 |
| **Histórico** | Calendário (energia/humor/agitação) e lista com filtros; **Dia** com detalhe e notas | RF-19 |
| **Caderno** | Lista (busca, tags, fixadas) + editor (autosave, humor, tags, sugestões). Em web: dois painéis | RF-50 |
| **Resumo para consulta** | Período e seções escolhidos; folha pronta para PDF; CSV | RF-41 |
| Ajustes | Modo de registro e estilo, blocos, lembretes, fatores, minha lista, contato, modo discreto, dados e backup, aparência, instalar, ajuda | RF-23–28 |
| Pausa · Ajuda | Pausa acolhedora; CVV 188 | RF-12/13, RF-26 |

## 4. Check-in em blocos (RF-45–49)

**Lista:** cada bloco é um cartão (nº, título, explicação, resumo se respondido, **Abrir/Fechar**). Um aberto por vez; manhã abre em Sono, demais em Humor.
**Dentro do bloco:** escala de 5 pontos com legenda *Muito abaixo · Habitual · Muito acima* e a dica "Toque em um ponto para registrar"; **Variou bastante**; **Detalhes adicionais** em listas com "Não quero detalhar agora".

| Bloco | Conteúdo |
|---|---|
| 01 Humor | Escala · variou · "o que mais esteve presente" · "como se comportou no dia" |
| 02 Energia e ativação | Energia · Agitação · (Ansiedade, modo Completo) · combinação · curso do dia |
| 03 Sono | Anel de 24 h (dormiu/acordou) · descanso · como foi dormir · (despertares, Completo) |
| 04 Pensamentos e cognição | Velocidade · mente presa · concentração · o que mais ocorreu |
| 05 Comportamento e sociabilidade | Começar tarefas · fala e socialização · iniciativa · cumpriu o essencial |
| 06 Impulsividade e compulsividade *(opcional)* | Houve impulso/episódio · **Registrar episódio** |
| 07 Rotina, medicação e consumo *(opcional)* | Medicação (+ horário no Completo) · consumo · café e última xícara · exercício · estressor · marcas do dia |
| 08 Ciclo menstrual *(opcional, desligado)* | Fase · sensações físicas |

Rodapé: "N de M blocos com registro" + barra + **Salvar check-in**. Sair guarda **rascunho** (volta na Home). Estilo alternativo **Uma por vez** (Ajustes).

## 5. Caderno (RF-50) — único lugar de escrita

- **Entradas:** cartão na Home · fim do check-in · depois do episódio ("Escrever sobre isso") · detalhe do dia · botão "Escrever" no próprio Caderno · tecla `N` (web).
- **Editor:** título opcional · texto em serifa · sugestões de início (somem ao digitar) · "Como eu estava" (5 rostos) · tags · fixar · excluir com **Desfazer** · "Salvo" · contagem de palavras. Nota vazia é descartada.
- **Privacidade:** fora do resumo para consulta; texto da tela avisa.

## 6. Versão web (≥ 960 px, RF-51)

Barra lateral fixa com destaque da seção atual · Home em duas colunas · Tendências com gráfico largo e cartões em colunas · Padrões e Ajustes em colunas · Histórico: calendário + lista · **Caderno em dois painéis** · Resumo: configuração à esquerda e folha à direita · folhas viram **janelas centrais** · avisos no canto · check-in em coluna central. **Atalhos:** `E` episódio · `C` check-in · `N` nova nota · `/` buscar · `Ctrl+K` paleta · `1–5` (modo guiado) · `Enter` · `←`.

## 7. Estados e microcopy

| Situação | Texto |
|---|---|
| Rascunho | "Você parou no meio. Quer continuar de onde parou?" |
| Já feito | "Registro concluído. Você pode ajustar se quiser." |
| Pausa | "Você está em pausa. Sem cobranças." |
| Poucos dados | "Ainda juntando dados · N de 21 dias" / "N de 5 episódios" |
| Caderno vazio | "Seu caderno está vazio. Escreva do jeito que vier." |
| Análise | "Descrições do que foi registrado. Coincidência não é causa." |

Termos proibidos na UI: "sintoma", "doença", "transtorno", "paciente", "falha", "streak". "Crise" só em Ajuda.

## 8. Verificação do protótipo (feita)

Percorridas 22+ telas e os fluxos por script · desktop 1370 px e celular 390 px conferidos · contraste AA nos temas claro e escuro (0 falhas de texto) · sem rolagem horizontal. **Ressalvas:** alvos de 40 px no calendário e nos segmentos; leitor de tela, Safari e dispositivo real não testados; Lighthouse não roda em `file://` (usar após o deploy).
