# Papelzin — Amigo Secreto e Amigo Havaiana

Documentação do módulo `secret-santa` (`apps/api/src/secret-santa/` e `apps/web/src/pages/secret-santa/`).

## O que o módulo cobre

- **Grupos com temas prontos (`havaianas`, `classic`, `chocolate`, `custom`)**:
  - No modo **Amigo Havaiana**, os campos padrão já incluem **numeração** (`shoeSize`, obrigatório), **modelo/estilo**, **cores favoritas**, **cores a evitar** e **observações**.
  - O organizador configura data, local, faixa de valor sugerida, auto-inscrição (`allowSelfJoin`) e aviso de presente pendente (`requireGiftInfo`).
- **Participantes manuais + modo híbrido (com conta ou sem cadastro)**:
  - O organizador adiciona participantes individualmente ou em lote (colando uma lista de nomes).
  - **Link geral do grupo (`/c/:inviteCode`)**: quem abre pode clicar em **"Sou eu!"** em um nome manual livre (com conta ou sem cadastro) ou se inscrever se `allowSelfJoin` estiver ativo.
    - Se a pessoa entrar logada com o mesmo e-mail cadastrado pelo organizador, o vínculo é aprovado na hora; caso contrário, fica pendente até o organizador aprovar com 1 clique.
  - **Link pessoal (`/p/:token`)**: gerado automaticamente para participantes manuais (enviável direto pelo WhatsApp).
    - Permite preencher a numeração da Havaiana/presente, definir um **PIN opcional de 4–6 dígitos**, clicar em **"Sortear meu amigo!"** e usar **perguntas anônimas** sem precisar criar conta.
    - Exibe um banner convidando quem está sem cadastro a **vincular seu e-mail / conta** para não perder o acesso e receber notificações por e-mail.
- **Motor de sorteio e sigilo**:
  - `draw-engine.ts` resolve um *derangement* válido respeitando todas as restrições (`secret_santa_exclusions`) usando backtracking aleatorizado com heurística MRV.
  - Nenhum endpoint de listagem ou gestão expõe `assignedToId`: nem o organizador vê quem tirou quem (apenas quem já revelou e quantos presentes foram comprados).
  - Cada participante clica em **"Sortear meu amigo!"** (`POST .../reveal`) para abrir o papelzin com toggle de **Mostrar/Esconder** anti-spoiler.
- **Perguntas anônimas (`secret_santa_questions`)**:
  - Após revelar quem tirou, o participante pode enviar perguntas anônimas ao sorteado e responder às perguntas anônimas recebidas (o autor nunca é retornado ao destinatário).

## Tabelas

- `secret_santa_groups`
- `secret_santa_participants`
- `secret_santa_exclusions`
- `secret_santa_questions`

Migration: `apps/api/src/database/migrations/1762300000000-AddSecretSanta.ts`.

## E-mails

- `secret-santa-drawn` — avisa participantes com e-mail quando o sorteio é realizado/refeito.
- `secret-santa-question` — avisa sobre nova pergunta anônima ou resposta recebida.
- `secret-santa-link-email` — salva o acesso do participante sem cadastro e oferece link para vincular a uma conta.
