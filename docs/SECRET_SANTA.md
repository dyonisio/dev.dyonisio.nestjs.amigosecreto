# Papelzin — Amigo Secreto e Amigo Havaiana

Documentação do módulo `secret-santa` (`apps/api/src/secret-santa/` e `apps/web/src/pages/secret-santa/`).

## O que o módulo cobre

- **Grupos com temas prontos (`havaianas`, `classic`, `chocolate`, `custom`)**:
  - No modo **Amigo Havaiana**, os campos padrão já incluem **numeração** (`shoeSize`, obrigatório), **modelo/estilo**, **cores favoritas**, **cores a evitar** e **observações**.
  - O organizador configura data, local, faixa de valor sugerida, auto-inscrição (`allowSelfJoin`) e aviso de presente pendente (`requireGiftInfo`).
- **Participantes manuais + modo híbrido (com conta ou sem cadastro)**:
  - O organizador adiciona participantes individualmente ou em lote (colando uma lista de nomes).
  - **Link geral do grupo (`/c/:inviteCode`)**: quem abre pode clicar em **"Sou eu!"** em um nome manual livre (com conta ou sem cadastro) e **entra na hora** (sem aprovação), ou se inscrever se `allowSelfJoin` estiver ativo.
    - O acesso fica salvo no navegador do celular para voltar em 1 clique caso reabra o link do grupo, e a página exibe quem já confirmou para ninguém achar que o nome sumiu.
    - Se alguém clicar no nome errado por engano, o organizador tem o botão **"Liberar nome"** em 1 clique.
  - **Link pessoal (`/p/:token`)**: gerado automaticamente para participantes manuais e sempre acessível para o organizador reenviar pelo WhatsApp se a pessoa fechar a aba.
    - Permite preencher a numeração da Havaiana/presente, definir um **PIN opcional de 4–6 dígitos**, clicar em **"Sortear meu amigo!"** e usar **perguntas anônimas** sem precisar criar conta.
    - Exibe um banner convidando quem está sem cadastro a **vincular seu e-mail / conta** para não perder o acesso e receber notificações por e-mail.
- **Grupos familiares e restrições**:
  - O organizador pode salvar **grupos familiares** (`familyGroups` em `secret_santa_groups`, ex.: *"Família Mateus"*, *"Casa da Vó"*) para que ninguém da mesma família se tire entre si, além de restrições individuais (`secret_santa_exclusions`).
- **Motor de sorteio e sigilo**:
  - `draw-engine.ts` resolve um *derangement* válido respeitando todas as restrições (`secret_santa_exclusions` + todos os pares de cada grupo familiar) usando backtracking aleatorizado com heurística MRV, e inclui `auditSecretSantaDraw` (selo de integridade sem spoilers exibido ao organizador).
  - Nenhum endpoint de listagem ou gestão expõe `assignedToId`: nem o organizador vê quem tirou quem (apenas quem já revelou e quantos presentes foram comprados).
  - Cada participante clica em **"Sortear meu amigo!"** (`POST .../reveal`) para abrir o papelzin com toggle de **Mostrar/Esconder** anti-spoiler.
  - O organizador pode **duplicar** um grupo (`POST /secret-santa/groups/:id/duplicate`) mantendo participantes, grupos familiares e restrições em um novo rascunho para testes (sem copiar confirmações de WhatsApp).
- **Perguntas anônimas (`secret_santa_questions`)**:
  - Após revelar quem tirou, o participante pode enviar perguntas anônimas ao sorteado e responder às perguntas anônimas recebidas (o autor nunca é retornado ao destinatário).
- **Notificações via WhatsApp (WAHA — Verificação global anti-banimento)**:
  - Campo opcional de celular/WhatsApp (`whatsappPhone`) junto ao e-mail no cadastro/edição de participantes, no **"Sou eu!"** e no portal do convidado.
  - Assim que uma pessoa envia **1 mensagem** ao bot Papelzin (seja pelo botão direto **"Ativar avisos no WhatsApp"** ou mandando um simples `"Oi"`), o webhook `POST /secret-santa/whatsapp/webhook` normaliza o número (resolvendo `+55`, formatação e 9º dígito BR) e o salva globalmente em `secret_santa_whatsapp_contacts`.
  - A partir disso, todos os participantes com aquele celular já ficam ativos (ex.: mãe gerenciando ela e o filho) e qualquer novo preenchimento desse mesmo número no site ativa o WhatsApp **automaticamente**, sem precisar mandar outra mensagem.
  - No painel do organizador aparece quem já ativou (`✓ WhatsApp ativo`) e um botão **"Avisar confirmados no WhatsApp"** (`POST /secret-santa/groups/:id/whatsapp/notify`) que dispara apenas para quem confirmou. Avisos de sorteio e perguntas anônimas também são enviados automaticamente no WhatsApp para quem ativou.
  - **Fila anti-bloqueio para lotes (`WhatsappQueue` / `whatsappWorker`)**: mensagens únicas (confirmação do webhook, pergunta/resposta anônima ou disparo para 1 pessoa) saem **na hora**; envios em lote (2+ destinatários) são encadeados via Amazon SQS (`DelaySeconds` aleatório entre **20s e 60s** entre cada mensagem) ou fila temporizada em memória em ambiente local.

## Tabelas

- `secret_santa_groups`
- `secret_santa_participants`
- `secret_santa_exclusions`
- `secret_santa_questions`
- `secret_santa_whatsapp_contacts`

Migrations: `1762300000000-AddSecretSanta.ts`, `1762400000000-AddSecretSantaFamilyGroups.ts`, `1762500000000-AddSecretSantaWhatsapp.ts` e `1762600000000-AddSecretSantaWhatsappContacts.ts` (em `apps/api/src/database/migrations/`).

## E-mails

- `secret-santa-drawn` — avisa participantes com e-mail quando o sorteio é realizado/refeito.
- `secret-santa-question` — avisa sobre nova pergunta anônima ou resposta recebida.
- `secret-santa-link-email` — salva o acesso do participante sem cadastro e oferece link para vincular a uma conta.
