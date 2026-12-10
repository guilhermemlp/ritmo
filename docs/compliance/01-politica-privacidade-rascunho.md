# Ritmo: política de privacidade e termos de uso (RASCUNHO)

> **Rascunho técnico, não é versão final.** Precisa de revisão por advogado(a) especialista em LGPD antes de ser publicado como tela do app. Campos entre colchetes dependem de decisões ainda abertas.

Written for: advogado(a) especialista em LGPD, que vai revisar o texto e responder às perguntas da seção "Pontos para a revisão jurídica".

---

## Base técnica verificada (para o advogado conferir)

Estes fatos foram verificados no código, em `web/src`:

- Nenhuma chamada a servidores externos. Os únicos `fetch` estão no service worker (`web/src/sw/sw.js`, servido em `/sw.js`), que busca os arquivos do próprio app.
- Sem SDK de analytics, rastreadores, telemetria ou login. Sem fontes ou scripts de terceiros carregados pelo app.
- Os dados ficam no IndexedDB do navegador, neste aparelho (base `ritmo-db`).
- O consentimento é registrado nas configurações (`consentAt`, data e hora).
- O PIN é guardado como hash SHA-256 com um salt em `localStorage` (`web/src/lib/pin.ts`).
- Exportação em CSV e backup em JSON, sem criptografia (`web/src/lib/db`).
- "Apagar tudo" existe em Ajustes → Dados (`wipeAll`).

---

## 1. Quem é responsável pelos dados

[NOME DO CONTROLADOR OU "a pessoa usuária"] — ver pergunta 1 abaixo.

O Ritmo funciona sem conta e sem servidor. Os dados são criados e guardados pela própria pessoa, no próprio aparelho.

## 2. Quais dados são registrados

- **Check-ins:** humor, energia, sono, pensamentos e cognição, comportamento, impulsividade, rotina (medicação, cafeína, exercício, estressores) e ciclo menstrual (opcional). Cada item é opcional.
- **Registros de episódio:** urgência, sinais antes do episódio, o que a pessoa buscou, desfecho e como se sentiu depois.
- **Caderno:** notas livres. Ficam fora do resumo para consulta.
- **Configurações:** modo essencial ou completo, lembretes, tema, modo discreto, PIN.

Todos esses dados são **dados de saúde**, que a LGPD classifica como sensíveis (art. 5º, II).

## 3. Base legal e consentimento

Na primeira abertura, antes do primeiro registro, a pessoa lê esta política e dá consentimento explícito para o tratamento dos dados de saúde no aparelho. A data do consentimento fica registrada.

[Confirmar a base legal com o advogado: consentimento específico e destacado (art. 11, I) ou outra.]

## 4. Onde os dados ficam

- Somente no aparelho, no armazenamento do navegador ou do app instalado.
- Nada é enviado para a internet pelo Ritmo.
- Nenhum terceiro recebe as respostas.
- O navegador pode apagar dados de um site se faltar espaço. O app pede armazenamento persistente e mostra se a permissão foi concedida (Ajustes → Dados).

## 5. Compartilhamento feito pela pessoa

A pessoa pode exportar os dados em CSV ou em backup JSON, e compartilhar esses arquivos, por exemplo com o profissional de saúde.

> **Aviso na tela de exportação:** o arquivo não é criptografado. Quem o recebe passa a ter os dados. Guarde o arquivo em local seguro.

Backups automáticos do sistema operacional (por exemplo, de fotos ou de arquivos do aparelho) podem copiar os arquivos exportados. Isso está fora do controle do Ritmo.

## 6. PIN e modo discreto

- O PIN protege a abertura do app na interface. Ele **não criptografa** os dados gravados no aparelho.
- Quem tiver acesso técnico ao aparelho ou ao navegador pode ler os dados gravados.
- No modo discreto, o nome do app e as notificações usam um texto neutro.

## 7. Lembretes

Os lembretes são notificações locais, disparadas pelo próprio aparelho, enquanto o app está aberto ou em segundo plano. Não existe servidor de notificações. A permissão de notificação é pedida apenas quando a pessoa ativa um lembrete.

## 8. Direitos da pessoa (art. 18 da LGPD)

| Direito | Como exercer no Ritmo |
|---|---|
| Confirmação e acesso | Os dados aparecem nas telas do app (Histórico, Padrões, Resumo) |
| Correção | Editar o registro ou a nota |
| Eliminação | Apagar um registro, uma nota, ou tudo (Ajustes → Dados → Apagar tudo) |
| Portabilidade | Exportar CSV ou backup JSON |
| Revogação do consentimento | Apagar os dados. Sem consentimento não há tratamento. |

[Definir se há um canal de contato do desenvolvedor para dúvidas. Como não há dado no servidor, o desenvolvedor não consegue atender pedidos sobre dados de uma pessoa específica.]

## 9. Retenção

Os dados ficam no aparelho até a pessoa apagá-los. Não há prazo automático de exclusão.

## 10. Idade mínima

[Definir: 18 anos, ou regra para adolescentes e responsáveis.]

## 11. Não é diagnóstico e não substitui tratamento

O Ritmo é um diário de acompanhamento. Não faz diagnóstico, não recomenda tratamento e não substitui profissionais de saúde.

Em sofrimento ou crise, o app mostra o CVV (188), gratuito e 24 horas. [Decidir com profissional de saúde mental se também deve mostrar o SAMU (192) e a orientação de procurar um serviço de urgência.]

## 12. Termos de uso (resumo)

- O app é uma ferramenta de registro pessoal. A pessoa decide o que registrar e o que compartilhar.
- Os gráficos e padrões são descrições do que foi registrado. Coincidência não é causa.
- O app é oferecido como está, [definir limitação de responsabilidade].
- Os dados de exemplo são fictícios e servem só para ver as telas de análise.

## 13. Alterações

Se esta política mudar, a pessoa será avisada na próxima abertura e precisará aceitar a nova versão. [Definir se é necessário novo consentimento.]

---

## Pontos para a revisão jurídica

1. **Papel do desenvolvedor.** O app é distribuído a terceiros, mas o desenvolvedor não recebe nem armazena dados. Ele é controlador, operador ou nenhum dos dois? Isso muda quem responde por um eventual incidente.
2. **Base legal.** Consentimento específico e destacado (art. 11, I) é suficiente para o registro pessoal? Há outra base que se aplique?
3. **Exportação sem criptografia.** O aviso basta, ou o arquivo deve ser criptografado com senha?
4. **PIN.** O texto diz que o PIN não protege os dados gravados. Isso precisa aparecer de forma clara antes de a pessoa criar o PIN?
5. **Compartilhamento com profissional.** Quem responde pelo que o profissional faz com o arquivo?
6. **Registro do consentimento.** Basta a data, ou é preciso guardar a versão do texto aceita?
7. **Coleta passiva futura.** O NFR-02 prevê consentimento explícito para coleta passiva em fase futura. Essa parte deve ficar fora desta versão?
8. **Menores de idade.** Qual regra aplicar?
9. **Cópias do sistema operacional.** O texto informa que backups automáticos do aparelho podem copiar os arquivos. Isso é suficiente?
10. **Distribuição.** O app será distribuído como PWA pelo navegador, ou também em lojas de aplicativos? Cada canal pode exigir textos próprios.
