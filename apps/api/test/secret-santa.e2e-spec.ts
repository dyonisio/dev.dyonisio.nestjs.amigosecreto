import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { Role } from '../src/common/enums/role.enum';
import { MailService } from '../src/mail/mail.service';
import { WahaService } from '../src/secret-santa/waha.service';
import { UsersService } from '../src/users/users.service';

describe('Secret Santa / Papelzin (e2e)', () => {
  let app: INestApplication<App>;
  let users: UsersService;
  let mail: MailService;
  let waha: WahaService;

  const http = () => request(app.getHttpServer());

  async function createAndLogin(name: string, email: string, role: Role = Role.USER) {
    const user = await users.create(
      { name, email, password: 'Password123', role },
      { emailVerified: true },
    );
    const res = await http()
      .post('/api/v1/auth/login')
      .send({ email, password: 'Password123' })
      .expect(200);
    return { user, token: res.body.accessToken as string };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication({ logger: false })) as INestApplication<App>;
    await app.init();
    users = app.get(UsersService);
    mail = app.get(MailService);
    waha = app.get(WahaService);
  });

  afterAll(() => app.close());
  afterEach(() => jest.restoreAllMocks());

  it('fluxo completo Amigo Havaiana: nomes manuais, "Sou eu!", convidado com PIN, vínculo de e-mail, sorteio sigiloso e perguntas anônimas', async () => {
    const owner = await createAndLogin('Mateus Organizador', 'owner@papelzin.test');
    const ana = await createAndLogin('Ana Clara', 'ana@papelzin.test');
    const joao = await createAndLogin('João Pedro', 'joao@papelzin.test');
    const outsider = await createAndLogin('Estranho', 'outsider@papelzin.test');

    // Lista vazia inicialmente
    const emptyList = await http()
      .get('/api/v1/secret-santa/groups')
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    expect(emptyList.body).toEqual([]);

    // Orçamento inválido -> 400
    await http()
      .post('/api/v1/secret-santa/groups')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Inválido', budgetMinCents: 9000, budgetMaxCents: 4000 })
      .expect(400);

    // 1. Organizador cria grupo Amigo Havaiana (já entra como participante automaticamente)
    const created = await http()
      .post('/api/v1/secret-santa/groups')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        name: 'Amigo Havaiana 2026',
        description: 'Tragam um par de Havaianas!',
        theme: 'havaianas',
        eventDate: '2026-12-24T22:00:00.000Z',
        eventLocation: 'Casa da Vó',
        budgetMinCents: 4000,
        budgetMaxCents: 8000,
      })
      .expect(201);

    const groupId = created.body.id as string;
    const inviteCode = created.body.inviteCode as string;
    expect(created.body.theme).toBe('havaianas');
    expect(created.body.participants).toHaveLength(1);
    expect(created.body.myParticipant.displayName).toBe('Mateus Organizador');

    // Não-membro não acessa o grupo
    await http()
      .get(`/api/v1/secret-santa/groups/${groupId}`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .expect(403);

    // 2. Adiciona 3 participantes manuais em lote (Ana com e-mail, João sem e-mail, Tio Carlos convidado)
    const added = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/participants`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        participants: [
          { displayName: 'Ana', contactEmail: 'ana@papelzin.test' },
          { displayName: 'João', nickname: 'Jão' },
          {
            displayName: 'Tio Carlos',
            giftPreferences: { shoeSize: '41/42', style: 'Top', favoriteColors: 'Azul marinho' },
          },
          { displayName: 'Para Remover' },
        ],
      })
      .expect(201);

    expect(added.body).toHaveLength(4);
    const [anaP, joaoP, carlosP, removeP] = added.body as Array<{ id: string }>;

    // Remove participante extra (e verifica limpeza automática de grupos familiares)
    const famBeforeRemove = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/families`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Com Removido', participantIds: [anaP.id, removeP.id] })
      .expect(201);
    await http()
      .delete(`/api/v1/secret-santa/groups/${groupId}/participants/${removeP.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(204);
    await http()
      .delete(`/api/v1/secret-santa/groups/${groupId}/families/${famBeforeRemove.body[0].id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(204);

    // Organizador edita dados de participante manual
    await http()
      .patch(`/api/v1/secret-santa/groups/${groupId}/participants/${carlosP.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ nickname: 'Carlão', giftPreferences: { notes: 'Prefere lisa' } })
      .expect(200);

    // 3. Página pública de convite lista os nomes manuais livres
    const publicInvite = await http().get(`/api/v1/secret-santa/invite/${inviteCode}`).expect(200);
    expect(publicInvite.body.unclaimedParticipants).toHaveLength(3);

    // 4. Ana clica "Sou eu!" logada -> e-mail bate, aprova automaticamente!
    const anaClaim = await http()
      .post(`/api/v1/secret-santa/invite/${inviteCode}/claim/${anaP.id}`)
      .set('Authorization', `Bearer ${ana.token}`)
      .send({})
      .expect(201);
    expect(anaClaim.body.status).toBe('claimed');

    // Não pode reivindicar nome já reivindicado
    await http()
      .post(`/api/v1/secret-santa/invite/${inviteCode}/claim/${anaP.id}`)
      .set('Authorization', `Bearer ${joao.token}`)
      .send({})
      .expect(409);

    // 5. João clica "Sou eu!" logado -> confirma NA HORA (sem precisar de aprovação!)
    const joaoClaim = await http()
      .post(`/api/v1/secret-santa/invite/${inviteCode}/claim/${joaoP.id}`)
      .set('Authorization', `Bearer ${joao.token}`)
      .send({ note: 'Oi, sou o João do financeiro!' })
      .expect(201);
    expect(joaoClaim.body.status).toBe('claimed');

    // Se alguém clicou por engano, o organizador pode "Liberar nome" em 1 clique
    const released = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/participants/${joaoP.id}/release-claim`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(201);
    expect(released.body.claimStatus).toBe('unclaimed');
    expect(released.body.hasAccount).toBe(false);

    // João confirma de novo na hora!
    const joaoClaimAgain = await http()
      .post(`/api/v1/secret-santa/invite/${inviteCode}/claim/${joaoP.id}`)
      .set('Authorization', `Bearer ${joao.token}`)
      .send({})
      .expect(201);
    expect(joaoClaimAgain.body.status).toBe('claimed');

    // 6. Tio Carlos acessa SEM CADASTRO pelo link individual gerado pelo organizador
    const linkRes = await http()
      .get(`/api/v1/secret-santa/groups/${groupId}/participants/${carlosP.id}/invite-link`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    expect(linkRes.body.token).toEqual(expect.any(String));
    const carlosToken = linkRes.body.token as string;

    // Link para participante que já tem conta volta null (sigilo)
    const anaLinkRes = await http()
      .get(`/api/v1/secret-santa/groups/${groupId}/participants/${anaP.id}/invite-link`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    expect(anaLinkRes.body.url).toBeNull();
    expect(anaLinkRes.body.hasAccount).toBe(true);

    // Tio Carlos abre o portal /p/:token sem conta -> pede para vincular e-mail (shouldPromptEmailLink = true)
    const carlosPortal = await http().get(`/api/v1/secret-santa/guest/${carlosToken}`).expect(200);
    expect(carlosPortal.body.unlocked).toBe(true);
    expect(carlosPortal.body.shouldPromptEmailLink).toBe(true);
    expect(carlosPortal.body.participant.giftPreferences.shoeSize).toBe('41/42');

    // Tio Carlos define um PIN de 4 dígitos para proteger o acesso dele
    const pinSet = await http()
      .post(`/api/v1/secret-santa/guest/${carlosToken}/pin`)
      .send({ pin: '4321' })
      .expect(201);
    const carlosPinSession = pinSet.body.pinSessionToken as string;

    // Sem header de PIN, o portal aparece bloqueado e bloqueia alterações
    const lockedPortal = await http().get(`/api/v1/secret-santa/guest/${carlosToken}`).expect(200);
    expect(lockedPortal.body.requiresPin).toBe(true);
    expect(lockedPortal.body.unlocked).toBe(false);
    expect(lockedPortal.body.participant).toBeNull();

    await http()
      .patch(`/api/v1/secret-santa/guest/${carlosToken}/preferences`)
      .send({ giftPreferences: { shoeSize: '43/44' } })
      .expect(401);

    // PIN errado -> 401; PIN certo -> 201
    await http()
      .post(`/api/v1/secret-santa/guest/${carlosToken}/pin/verify`)
      .send({ pin: '0000' })
      .expect(401);

    await http()
      .post(`/api/v1/secret-santa/guest/${carlosToken}/pin/verify`)
      .send({ pin: '4321' })
      .expect(201);

    // Tio Carlos salva e-mail + celular pelo banner de vínculo (recebe e-mail com link de acesso + criar conta)
    const linkEmailSpy = jest.spyOn(mail, 'sendSecretSantaLinkEmail');
    const linkEmailRes = await http()
      .post(`/api/v1/secret-santa/guest/${carlosToken}/link-email`)
      .set('x-guest-pin-token', carlosPinSession)
      .send({ email: 'carlos@papelzin.test', whatsappPhone: '(15) 99999-1111' })
      .expect(201);
    expect(linkEmailRes.body.email).toBe('carlos@papelzin.test');
    expect(linkEmailRes.body.accountExists).toBe(false);
    expect(linkEmailSpy).toHaveBeenCalledTimes(1);

    // Double opt-in WhatsApp: dono (logado) e Tio Carlos (convidado) geram código e confirmam via webhook WAHA
    jest.spyOn(waha, 'verifyWebhookSecret').mockImplementation((s) => s === 'hook-ok');
    jest.spyOn(waha, 'isEnabled').mockReturnValue(true);
    const wahaSendSpy = jest.spyOn(waha, 'sendText').mockResolvedValue(true);

    const ownerOptIn = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/whatsapp/opt-in`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ whatsappPhone: '15988887777' })
      .expect(201);
    expect(ownerOptIn.body.code).toMatch(/^PAPEL-[A-Z0-9]{6}$/);
    expect(ownerOptIn.body.optedIn).toBe(false);

    const carlosOptIn = await http()
      .post(`/api/v1/secret-santa/guest/${carlosToken}/whatsapp/opt-in`)
      .set('x-guest-pin-token', carlosPinSession)
      .send({})
      .expect(201);
    expect(carlosOptIn.body.code).toMatch(/^PAPEL-[A-Z0-9]{6}$/);

    // Webhook rejeita segredo inválido -> 401
    await http()
      .post('/api/v1/secret-santa/whatsapp/webhook?secret=wrong')
      .send({ event: 'message', payload: {} })
      .expect(401);

    // Webhook ignora eventos irrelevantes, fromMe e mensagens sem código
    const ignored1 = await http()
      .post('/api/v1/secret-santa/whatsapp/webhook?secret=hook-ok')
      .send({ event: 'session.status', payload: {} })
      .expect(200);
    expect(ignored1.body.matched).toBe(false);

    const ignored2 = await http()
      .post('/api/v1/secret-santa/whatsapp/webhook?secret=hook-ok')
      .send({
        event: 'message',
        payload: { fromMe: true, from: '5515988887777@c.us', body: ownerOptIn.body.code },
      })
      .expect(200);
    expect(ignored2.body.matched).toBe(false);

    // 1ª mensagem de um número novo (ainda não preenchido em nenhum participante) já o salva como número seguro global!
    const globalFirst = await http()
      .post('/api/v1/secret-santa/whatsapp/webhook?secret=hook-ok')
      .send({
        event: 'message',
        payload: { fromMe: false, from: '5515966665555@c.us', body: 'Oi tudo bem?' },
      })
      .expect(200);
    expect(globalFirst.body.matched).toBe(true);
    expect(globalFirst.body.participantId).toBeNull();

    // 2ª mensagem aleatória do mesmo número já verificado (com código inexistente) não faz spam
    const ignored4 = await http()
      .post('/api/v1/secret-santa/whatsapp/webhook?secret=hook-ok')
      .send({
        event: 'message',
        payload: { fromMe: false, from: '5515966665555@c.us', body: 'Código PAPEL-ZZZZZZ' },
      })
      .expect(200);
    expect(ignored4.body.matched).toBe(false);

    // Tio Carlos manda a mensagem com o código dele -> confirma opt-in e salva o número globalmente!
    const matched = await http()
      .post('/api/v1/secret-santa/whatsapp/webhook')
      .set('x-waha-webhook-secret', 'hook-ok')
      .send({
        event: 'message',
        payload: {
          fromMe: false,
          from: '5515999991111@c.us',
          body: `Oi Papelzin! Quero receber avisos. (Ref: ${carlosOptIn.body.code})`,
        },
      })
      .expect(200);
    expect(matched.body.matched).toBe(true);
    expect(matched.body.participantId).toBe(carlosP.id);
    expect(wahaSendSpy).toHaveBeenCalledWith(
      '5515999991111@c.us',
      expect.stringContaining('Pronto'),
    );

    // Organizador dispara aviso pelo bot -> só envia para quem confirmou (1 enviado, 3 pulados)
    const notifyRes = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/whatsapp/notify`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ message: 'Confiram o número da Havaiana!' })
      .expect(201);
    expect(notifyRes.body).toEqual({ sent: 1, queued: 0, skipped: 3 });

    // Caso "mãe + filho" (verificação global): ao informar um celular já verificado antes
    // (mesmo em outro formato BR, sem 55 / com máscara), já ativa automaticamente E envia o link no WhatsApp!
    wahaSendSpy.mockClear();
    const autoVerified = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/whatsapp/opt-in`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ whatsappPhone: '(15) 96666-5555' })
      .expect(201);
    expect(autoVerified.body.optedIn).toBe(true);
    expect(wahaSendSpy).toHaveBeenCalledWith(
      '5515966665555@c.us',
      expect.stringContaining('foi vinculado(a) ao seu WhatsApp'),
    );

    // Chamar de novo com o mesmo telefone já ativo não duplica mensagem no WhatsApp
    wahaSendSpy.mockClear();
    const repeatAuto = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/whatsapp/opt-in`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ whatsappPhone: '15966665555' })
      .expect(201);
    expect(repeatAuto.body.optedIn).toBe(true);
    expect(wahaSendSpy).not.toHaveBeenCalled();

    // Trocar o telefone do organizador para um número ainda não verificado limpa o opt-in antigo
    const unverifiedAgain = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/whatsapp/opt-in`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ whatsappPhone: '15977776666' })
      .expect(201);
    expect(unverifiedAgain.body.optedIn).toBe(false);

    // Atualizar o celular de um participante via painel do organizador para um número já verificado
    // também auto-ativa e envia o link pessoal no WhatsApp!
    wahaSendSpy.mockClear();
    await http()
      .patch(`/api/v1/secret-santa/groups/${groupId}/participants/${carlosP.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ whatsappPhone: '(15) 96666-5555' })
      .expect(200);
    expect(wahaSendSpy).toHaveBeenCalledWith(
      '5515966665555@c.us',
      expect.stringContaining('foi vinculado(a) ao seu WhatsApp'),
    );
    // Limpar o celular (null) desativa o opt-in daquele participante
    await http()
      .patch(`/api/v1/secret-santa/groups/${groupId}/participants/${carlosP.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ whatsappPhone: null })
      .expect(200);
    // Re-vincular Tio Carlos no número original dele via webhook (já verificado) para manter o estado do teste
    await http()
      .patch(`/api/v1/secret-santa/groups/${groupId}/participants/${carlosP.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ whatsappPhone: '5515999991111' })
      .expect(200);

    // Forçar ativação de WhatsApp: usuário comum (mesmo organizador) recebe 403; só ADMIN pode!
    await http()
      .post(
        `/api/v1/secret-santa/groups/${groupId}/participants/${joaoP.id}/whatsapp/force-activate`,
      )
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ whatsappPhone: '15944443333' })
      .expect(403);

    const admin = await createAndLogin('Admin Papelzin', 'admin.wa@papelzin.test', Role.ADMIN);
    // Sem número válido -> 400
    await http()
      .post(
        `/api/v1/secret-santa/groups/${groupId}/participants/${joaoP.id}/whatsapp/force-activate`,
      )
      .set('Authorization', `Bearer ${admin.token}`)
      .send({})
      .expect(400);

    // WAHA diz que número não existe no WhatsApp -> 400
    const checkSpy = jest
      .spyOn(waha, 'resolveChatIdForPhone')
      .mockResolvedValueOnce({ exists: false, chatId: null })
      .mockResolvedValueOnce({ exists: true, chatId: '5515944443333@c.us' });
    await http()
      .post(
        `/api/v1/secret-santa/groups/${groupId}/participants/${joaoP.id}/whatsapp/force-activate`,
      )
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ whatsappPhone: '15944443333' })
      .expect(400);

    // Número válido -> ativa imediatamente sem precisar o participante mandar msg antes!
    const forcedWa = await http()
      .post(
        `/api/v1/secret-santa/groups/${groupId}/participants/${joaoP.id}/whatsapp/force-activate`,
      )
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ whatsappPhone: '15944443333' })
      .expect(201);
    expect(forcedWa.body.whatsappOptedIn).toBe(true);
    expect(forcedWa.body.whatsappPhone).toBe('15944443333');
    checkSpy.mockRestore();

    // Mensagem de teste WhatsApp (admin only): usuário comum -> 403; inválido/inexistente -> 400; admin ok -> 201
    await http()
      .post('/api/v1/secret-santa/admin/whatsapp/test')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ whatsappPhone: '15944443333' })
      .expect(403);
    await http()
      .post('/api/v1/secret-santa/admin/whatsapp/test')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ whatsappPhone: '123' })
      .expect(400);

    const testCheckSpy = jest
      .spyOn(waha, 'resolveChatIdForPhone')
      .mockResolvedValueOnce({ exists: false, chatId: null })
      .mockResolvedValueOnce({ exists: true, chatId: '5515944443333@c.us' });
    await http()
      .post('/api/v1/secret-santa/admin/whatsapp/test')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ whatsappPhone: '15944443333' })
      .expect(400);

    wahaSendSpy.mockClear();
    const testOk = await http()
      .post('/api/v1/secret-santa/admin/whatsapp/test')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ whatsappPhone: '15944443333' })
      .expect(201);
    expect(testOk.body).toEqual({ sent: true, chatId: '5515944443333@c.us' });
    expect(wahaSendSpy).toHaveBeenCalledWith(
      '5515944443333@c.us',
      expect.stringContaining('Teste do bot'),
    );
    testCheckSpy.mockRestore();

    // Com bot desligado -> 400
    jest.spyOn(waha, 'isEnabled').mockReturnValueOnce(false);
    await http()
      .post('/api/v1/secret-santa/admin/whatsapp/test')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ whatsappPhone: '15944443333' })
      .expect(400);

    // 7. Todos preenchem a numeração da Havaiana (tentar sortear antes avisa missingGiftInfo)
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/draw`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({})
      .expect(400);

    await http()
      .patch(`/api/v1/secret-santa/groups/${groupId}/my-preferences`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        giftPreferences: { shoeSize: '39/40', style: 'Tradicional', favoriteColors: 'Preto' },
      })
      .expect(200);

    await http()
      .patch(`/api/v1/secret-santa/groups/${groupId}/my-preferences`)
      .set('Authorization', `Bearer ${ana.token}`)
      .send({ giftPreferences: { shoeSize: '37/38', style: 'Slim', favoriteColors: 'Rosa' } })
      .expect(200);

    await http()
      .patch(`/api/v1/secret-santa/groups/${groupId}/my-preferences`)
      .set('Authorization', `Bearer ${joao.token}`)
      .send({ giftPreferences: { shoeSize: '43/44', style: 'Slide', avoidColors: 'Branco' } })
      .expect(200);

    // 8. Organizador salva Grupo Familiar (Ana e João) + valida edição/remoção e restrição no sorteio
    const ownerParticipantId = created.body.myParticipant.id as string;
    const famCreated = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/families`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Casal Ana & João', participantIds: [anaP.id, joaoP.id] })
      .expect(201);
    expect(famCreated.body).toHaveLength(1);
    expect(famCreated.body[0].name).toBe('Casal Ana & João');
    expect(famCreated.body[0].members).toHaveLength(2);

    const famUpdated = await http()
      .patch(`/api/v1/secret-santa/groups/${groupId}/families/${famCreated.body[0].id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Família Ana & João', participantIds: [anaP.id, joaoP.id] })
      .expect(200);
    expect(famUpdated.body[0].name).toBe('Família Ana & João');

    // Também cria uma família temporária e remove para cobrir DELETE
    const tempFam = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/families`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Temp', participantIds: [ownerParticipantId, carlosP.id] })
      .expect(201);
    await http()
      .delete(`/api/v1/secret-santa/groups/${groupId}/families/${tempFam.body[1].id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(204);

    // Restrição individual válida (dono não tira Carlos) + inválida (si mesmo -> 400)
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/exclusions`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        participantId: ownerParticipantId,
        excludedParticipantId: carlosP.id,
        bidirectional: false,
      })
      .expect(201);

    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/exclusions`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ participantId: anaP.id, excludedParticipantId: anaP.id })
      .expect(400);

    // 9. Organizador dispara o sorteio -> e-mails enviados e sigilo preservado
    const drawnSpy = jest.spyOn(mail, 'sendSecretSantaDrawn');
    const drawnGroup = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/draw`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({})
      .expect(201);

    expect(drawnGroup.body.status).toBe('drawn');
    expect(drawnGroup.body.drawAudit).toEqual({
      valid: true,
      totalParticipants: 4,
      assignedCount: 4,
      uniqueReceiversCount: 4,
      duplicateReceiversCount: 0,
      unassignedCount: 0,
      selfDrawsCount: 0,
      ruleViolationsCount: 0,
    });
    expect(drawnGroup.body.myParticipant.revealed).toBe(false);
    expect(drawnGroup.body.myParticipant.assignedTo).toBeNull();

    // Não permite adicionar participante novo enquanto o sorteio está fechado
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/participants`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ participants: [{ displayName: 'Intruso' }] })
      .expect(400);

    // Duplica o grupo inteiro (nomes, numerações e famílias) em um novo sorteio aberto para testes!
    const duplicated = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/duplicate`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(201);
    expect(duplicated.body.id).not.toBe(groupId);
    expect(duplicated.body.name).toBe('Amigo Havaiana 2026 (cópia)');
    expect(duplicated.body.status).toBe('open');
    expect(duplicated.body.drawAudit).toBeNull();
    expect(duplicated.body.participants).toHaveLength(4);
    expect(duplicated.body.familyGroups).toHaveLength(1);
    expect(duplicated.body.familyGroups[0].name).toBe('Família Ana & João');
    expect(duplicated.body.familyGroups[0].members).toHaveLength(2);
    expect(duplicated.body.exclusions).toHaveLength(1);
    // Garante que nenhum participante na listagem vaza assignedToId
    for (const p of drawnGroup.body.participants) {
      expect(p.assignedToId).toBeUndefined();
      expect(p.assignedTo).toBeUndefined();
    }
    expect(drawnSpy).toHaveBeenCalledTimes(4);

    // Não pode perguntar antes de revelar
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/questions`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ question: 'Antes de revelar?' })
      .expect(400);

    // 10. Cada pessoa clica em "Sortear / Revelar meu amigo!"
    const ownerReveal = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/reveal`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(201);
    const anaReveal = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/reveal`)
      .set('Authorization', `Bearer ${ana.token}`)
      .expect(201);
    const joaoReveal = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/reveal`)
      .set('Authorization', `Bearer ${joao.token}`)
      .expect(201);
    const carlosReveal = await http()
      .post(`/api/v1/secret-santa/guest/${carlosToken}/reveal`)
      .set('x-guest-pin-token', carlosPinSession)
      .expect(201);

    // Verifica restrições e bijeção completa
    expect(anaReveal.body.assignedTo.id).not.toBe(joaoP.id);
    expect(joaoReveal.body.assignedTo.id).not.toBe(anaP.id);
    expect(carlosReveal.body.assignedTo.giftPreferences.shoeSize).toEqual(expect.any(String));
    const drawnTargets = new Set([
      ownerReveal.body.assignedTo.id,
      anaReveal.body.assignedTo.id,
      joaoReveal.body.assignedTo.id,
      carlosReveal.body.assignedTo.id,
    ]);
    expect(drawnTargets.size).toBe(4);

    // Marca "Já comprei o presente"
    const boughtOwner = await http()
      .patch(`/api/v1/secret-santa/groups/${groupId}/my-gift-status`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ giftBought: true })
      .expect(200);
    expect(boughtOwner.body.giftBought).toBe(true);

    const boughtCarlos = await http()
      .patch(`/api/v1/secret-santa/guest/${carlosToken}/gift-status`)
      .set('x-guest-pin-token', carlosPinSession)
      .send({ giftBought: true })
      .expect(200);
    expect(boughtCarlos.body.giftBought).toBe(true);

    // 11. Perguntas anônimas (Tio Carlos pergunta -> quem ele tirou responde sem saber quem perguntou)
    const questionSpy = jest.spyOn(mail, 'sendSecretSantaQuestion');
    const asked = await http()
      .post(`/api/v1/secret-santa/guest/${carlosToken}/questions`)
      .set('x-guest-pin-token', carlosPinSession)
      .send({ question: 'Você gosta de estampa tropical?' })
      .expect(201);
    expect(asked.body.direction).toBe('sent');
    expect(asked.body.askerParticipantId).toBeUndefined();
    expect(questionSpy).toHaveBeenCalledTimes(1);

    // Descobre qual usuário logado recebeu a pergunta de Tio Carlos e responde
    const targetId = carlosReveal.body.assignedTo.id as string;
    const tokenByParticipant = new Map<string, string>([
      [drawnGroup.body.myParticipant.id, owner.token],
      [anaP.id, ana.token],
      [joaoP.id, joao.token],
    ]);
    const targetAuthToken = tokenByParticipant.get(targetId)!;

    const targetQuestions = await http()
      .get(`/api/v1/secret-santa/groups/${groupId}/questions`)
      .set('Authorization', `Bearer ${targetAuthToken}`)
      .expect(200);
    expect(targetQuestions.body.received).toHaveLength(1);
    expect(targetQuestions.body.received[0].askerParticipantId).toBeUndefined();

    const answered = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/questions/${asked.body.id}/answer`)
      .set('Authorization', `Bearer ${targetAuthToken}`)
      .send({ answer: 'Prefiro lisa mesmo!' })
      .expect(201);
    expect(answered.body.answer).toBe('Prefiro lisa mesmo!');

    // Responder duas vezes -> 409
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/questions/${asked.body.id}/answer`)
      .set('Authorization', `Bearer ${targetAuthToken}`)
      .send({ answer: 'Segunda tentativa' })
      .expect(409);

    // Tio Carlos vê a resposta no portal dele
    const carlosQuestions = await http()
      .get(`/api/v1/secret-santa/guest/${carlosToken}/questions`)
      .set('x-guest-pin-token', carlosPinSession)
      .expect(200);
    expect(carlosQuestions.body.sent[0].answer).toBe('Prefiro lisa mesmo!');

    // 12. Refazer sorteio funciona e zera revelações; depois finaliza grupo
    const redrawn = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/redraw`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({})
      .expect(201);
    expect(redrawn.body.myParticipant.revealed).toBe(false);

    // Finaliza grupo
    const finished = await http()
      .patch(`/api/v1/secret-santa/groups/${groupId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ status: 'finished' })
      .expect(200);
    expect(finished.body.status).toBe('finished');
  });

  it('fluxo de "Sou eu!" sem cadastro + auto-inscrição + vincular conta + rotação de link + exclusão do grupo', async () => {
    const owner = await createAndLogin('Dona Maria', 'maria@papelzin.test');
    const convidadoConta = await createAndLogin('Lucas Conta', 'lucas@papelzin.test');
    const outroUser = await createAndLogin('Bia Auto', 'bia@papelzin.test');

    const group = await http()
      .post('/api/v1/secret-santa/groups')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        name: 'Amigo Secreto da Família',
        theme: 'classic',
        includeOwnerAsParticipant: true,
      })
      .expect(201);

    const groupId = group.body.id as string;
    const code = group.body.inviteCode as string;

    const [manual] = (
      await http()
        .post(`/api/v1/secret-santa/groups/${groupId}/participants`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ participants: [{ displayName: 'Primo Lucas' }] })
        .expect(201)
    ).body as Array<{ id: string }>;

    // Convidado SEM cadastro clica em "Sou eu!" no link geral -> confirma na hora e já abre!
    const guestClaim = await http()
      .post(`/api/v1/secret-santa/invite/${code}/guest-claim/${manual.id}`)
      .send({ note: 'Sou o Lucas!', email: 'lucas@papelzin.test' })
      .expect(201);
    expect(guestClaim.body.status).toBe('claimed');
    const guestToken = guestClaim.body.guestToken as string;

    // Organizador ainda consegue pegar o link pessoal para reenviar no WhatsApp se Lucas perder a aba!
    const manualLink = await http()
      .get(`/api/v1/secret-santa/groups/${groupId}/participants/${manual.id}/invite-link`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    expect(manualLink.body.token).toBe(guestToken);

    // Portal do convidado já abre desbloqueado na hora!
    const unlocked = await http().get(`/api/v1/secret-santa/guest/${guestToken}`).expect(200);
    expect(unlocked.body.claimStatus).toBe('claimed');
    expect(unlocked.body.unlocked).toBe(true);
    expect(unlocked.body.shouldPromptEmailLink).toBe(true);

    // Depois o convidado decide vincular à conta dele
    const linked = await http()
      .post(`/api/v1/secret-santa/guest/${guestToken}/link-account`)
      .set('Authorization', `Bearer ${convidadoConta.token}`)
      .expect(201);
    expect(linked.body.myParticipant.hasAccount).toBe(true);

    // Token antigo de convidado deixa de valer após vincular à conta
    await http().get(`/api/v1/secret-santa/guest/${guestToken}`).expect(404);

    // Auto-inscrição logado + sem cadastro
    const userJoin = await http()
      .post(`/api/v1/secret-santa/invite/${code}/join`)
      .set('Authorization', `Bearer ${outroUser.token}`)
      .send({ nickname: 'Biazinha' })
      .expect(201);
    expect(userJoin.body.status).toBe('claimed');

    const guestJoin = await http()
      .post(`/api/v1/secret-santa/invite/${code}/guest-join`)
      .send({ displayName: 'Vovô Zé', email: 'ze@papelzin.test' })
      .expect(201);
    expect(guestJoin.body.guestToken).toEqual(expect.any(String));

    // Organizador rotaciona link do convidado Vovô Zé e testa desabilitar auto-inscrição
    const rotated = await http()
      .post(
        `/api/v1/secret-santa/groups/${groupId}/participants/${guestJoin.body.participantId}/rotate-link`,
      )
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(201);
    expect(rotated.body.token).not.toBe(guestJoin.body.guestToken);

    await http()
      .patch(`/api/v1/secret-santa/groups/${groupId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ allowSelfJoin: false, theme: 'havaianas' })
      .expect(200);

    await http()
      .post(`/api/v1/secret-santa/invite/${code}/guest-join`)
      .send({ displayName: 'Bloqueado' })
      .expect(403);

    // Force draw mesmo sem preencher presentes
    const forcedDraw = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/draw`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ force: true })
      .expect(201);
    expect(forcedDraw.body.status).toBe('drawn');

    // Reabrir grupo volta para open
    const reopened = await http()
      .patch(`/api/v1/secret-santa/groups/${groupId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ status: 'open' })
      .expect(200);
    expect(reopened.body.status).toBe('open');

    // Excluir grupo
    await http()
      .delete(`/api/v1/secret-santa/groups/${groupId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(204);

    await http()
      .get(`/api/v1/secret-santa/groups/${groupId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(404);
  });

  it('cobre listagem com grupos, validações de borda, remoção de restrições e resposta de convidado', async () => {
    const owner = await createAndLogin('Org Edge', 'org.edge@papelzin.test');
    const member = await createAndLogin('Member Edge', 'mem.edge@papelzin.test');

    const created = await http()
      .post('/api/v1/secret-santa/groups')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        name: 'Grupo Edge',
        theme: 'custom',
        description: 'Regras',
        eventLocation: 'Sala',
        requireGiftInfo: false,
      })
      .expect(201);
    const groupId = created.body.id as string;
    const code = created.body.inviteCode as string;

    // Listagem com grupos existentes
    const listRes = await http()
      .get('/api/v1/secret-santa/groups')
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    expect(listRes.body.some((g: { id: string }) => g.id === groupId)).toBe(true);

    // Erros antes do sorteio (minParticipants, finish before draw, reveal/gift-status/ask before draw)
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/draw`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({})
      .expect(400);
    await http()
      .patch(`/api/v1/secret-santa/groups/${groupId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ status: 'finished' })
      .expect(400);
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/reveal`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(400);
    await http()
      .patch(`/api/v1/secret-santa/groups/${groupId}/my-gift-status`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ giftBought: true })
      .expect(400);
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/questions`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ question: 'Oi?' })
      .expect(400);

    // Convite/token inexistentes -> 404
    await http().get('/api/v1/secret-santa/invite/nao-existe').expect(404);
    await http().get('/api/v1/secret-santa/guest/nao-existe').expect(404);

    // Adiciona 2 participantes manuais (total 3 com owner)
    const [pA, pB] = (
      await http()
        .post(`/api/v1/secret-santa/groups/${groupId}/participants`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ participants: [{ displayName: 'Convidado A' }, { displayName: 'Convidado B' }] })
        .expect(201)
    ).body as Array<{ id: string }>;

    // Não-organizador não pode liberar nome -> 403
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/participants/${pA.id}/release-claim`)
      .set('Authorization', `Bearer ${member.token}`)
      .expect(403);

    // Member se inscreve via auto-inscrição e tenta se inscrever de novo / reivindicar de novo -> 409
    await http()
      .post(`/api/v1/secret-santa/invite/${code}/join`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({})
      .expect(201);
    await http()
      .post(`/api/v1/secret-santa/invite/${code}/join`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({})
      .expect(409);
    await http()
      .post(`/api/v1/secret-santa/invite/${code}/claim/${pA.id}`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({})
      .expect(409);

    // Convidado A pega link, edita preferências, define PIN e tenta definir PIN 2x -> 409
    const linkA = await http()
      .get(`/api/v1/secret-santa/groups/${groupId}/participants/${pA.id}/invite-link`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    const tokenA = linkA.body.token as string;
    await http()
      .patch(`/api/v1/secret-santa/guest/${tokenA}/preferences`)
      .send({ displayName: 'Convidado A Edit', giftPreferences: { notes: 'Gosto de livros' } })
      .expect(200);
    const pinA = await http()
      .post(`/api/v1/secret-santa/guest/${tokenA}/pin`)
      .send({ pin: '1234' })
      .expect(201);
    await http().post(`/api/v1/secret-santa/guest/${tokenA}/pin`).send({ pin: '5678' }).expect(409);

    // Member já está no grupo -> não pode vincular link de convidado A -> 409
    await http()
      .post(`/api/v1/secret-santa/guest/${tokenA}/link-account`)
      .set('Authorization', `Bearer ${member.token}`)
      .set('x-guest-pin-token', pinA.body.pinSessionToken)
      .expect(409);

    // Convidado B clica "Sou eu!" sem cadastro -> já entra confirmado na hora!
    const claimB = await http()
      .post(`/api/v1/secret-santa/invite/${code}/guest-claim/${pB.id}`)
      .send({ note: 'B' })
      .expect(201);
    expect(claimB.body.status).toBe('claimed');

    // Tentar claim duplicado como convidado -> 409
    await http()
      .post(`/api/v1/secret-santa/invite/${code}/guest-claim/${pB.id}`)
      .send({})
      .expect(409);

    // Validação de família: mínimo 2 membros distintos -> 400; família inexistente -> 404
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/families`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Duplicado', participantIds: [pA.id, pA.id] })
      .expect(400);
    await http()
      .patch(`/api/v1/secret-santa/groups/${groupId}/families/11111111-1111-4111-8111-999999999999`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Inexistente', participantIds: [pA.id, pB.id] })
      .expect(404);
    await http()
      .delete(
        `/api/v1/secret-santa/groups/${groupId}/families/11111111-1111-4111-8111-999999999999`,
      )
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(404);

    // Organizador rotaciona link de usuário já vinculado -> 409
    await http()
      .post(
        `/api/v1/secret-santa/groups/${groupId}/participants/${created.body.myParticipant.id}/rotate-link`,
      )
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(409);

    // Cria exclusões impossíveis (pA não pode tirar ninguém) -> 400 impossibleDraw, depois remove exclusões
    const ex1 = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/exclusions`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        participantId: pA.id,
        excludedParticipantId: pB.id,
        bidirectional: false,
      })
      .expect(201);
    const ex2 = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/exclusions`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        participantId: pA.id,
        excludedParticipantId: created.body.myParticipant.id,
        bidirectional: false,
      })
      .expect(201);
    const detailNow = await http()
      .get(`/api/v1/secret-santa/groups/${groupId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    const memberParticipant = (
      detailNow.body.participants as Array<{ id: string; displayName: string }>
    ).find((p) => p.displayName === 'Member Edge')!;
    const ex3 = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/exclusions`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        participantId: pA.id,
        excludedParticipantId: memberParticipant.id,
        bidirectional: false,
      })
      .expect(201);

    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/draw`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({})
      .expect(400);

    // Remove as 3 exclusões e tenta remover inexistente -> 404
    for (const ex of ex3.body as Array<{ id: string }>) {
      await http()
        .delete(`/api/v1/secret-santa/groups/${groupId}/exclusions/${ex.id}`)
        .set('Authorization', `Bearer ${owner.token}`)
        .expect(204);
    }
    expect(ex1.body.length).toBeGreaterThanOrEqual(1);
    expect(ex2.body.length).toBeGreaterThanOrEqual(2);
    await http()
      .delete(`/api/v1/secret-santa/groups/${groupId}/exclusions/${ex1.body[0].id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(404);

    // Ativa WhatsApp (opt-in) para todos os 4 participantes sem whatsappPhone prévio
    // para validar preenchimento automático via @c.us, disparo em grupo aberto, sorteio e perguntas anônimas
    const waha = app.get(WahaService);
    const enabledSpy = jest.spyOn(waha, 'isEnabled').mockReturnValue(true);
    const secretSpy = jest.spyOn(waha, 'verifyWebhookSecret').mockReturnValue(true);
    const sendSpy = jest.spyOn(waha, 'sendText').mockResolvedValue(true);

    const optOwner = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/whatsapp/opt-in`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({})
      .expect(201);
    const optMember = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/whatsapp/opt-in`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ whatsappPhone: '15999000001' })
      .expect(201);
    // pA e pB compartilham o MESMO celular (ex.: mãe e filho): 1 única mensagem ativa ambos!
    await http()
      .post(`/api/v1/secret-santa/guest/${tokenA}/whatsapp/opt-in`)
      .set('x-guest-pin-token', pinA.body.pinSessionToken)
      .send({ whatsappPhone: '(15) 99900-0002' })
      .expect(201);
    await http()
      .post(`/api/v1/secret-santa/guest/${claimB.body.guestToken}/whatsapp/opt-in`)
      .send({ whatsappPhone: '15999000002' })
      .expect(201);

    // Owner via código + @c.us (preenche whatsappPhone automaticamente)
    await http()
      .post('/api/v1/secret-santa/whatsapp/webhook?secret=ok')
      .send({
        event: 'message.any',
        payload: {
          fromMe: false,
          from: '5515999000000@c.us',
          body: `Quero avisos ${optOwner.body.code}`,
        },
      })
      .expect(200);

    // Member via @lid (resolvido por resolvePhoneFromLid)
    const lidSpy = jest.spyOn(waha, 'resolvePhoneFromLid').mockResolvedValue('5515999000001@c.us');
    await http()
      .post('/api/v1/secret-santa/whatsapp/webhook?secret=ok')
      .send({
        event: 'message',
        payload: {
          fromMe: false,
          from: '998877665544@lid',
          body: `Oi ${optMember.body.code}`,
        },
      })
      .expect(200);
    lidSpy.mockRestore();

    // Mãe + filho (pA e pB) mandam 1 única mensagem "Oi" sem código -> ativa OS DOIS de uma vez!
    sendSpy.mockClear();
    const multiMatch = await http()
      .post('/api/v1/secret-santa/whatsapp/webhook?secret=ok')
      .send({
        event: 'message',
        payload: {
          fromMe: false,
          from: '5515999000002@c.us',
          body: 'Oi Papelzin!',
        },
      })
      .expect(200);
    expect(multiMatch.body.matched).toBe(true);
    expect(sendSpy).toHaveBeenCalledWith(
      '5515999000002@c.us',
      expect.stringContaining('2 participações'),
    );

    // Disparo em grupo ainda aberto, simulando 1 falha de envio (skipped++) e sem mensagem customizada
    sendSpy.mockResolvedValueOnce(false);
    const openNotify = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/whatsapp/notify`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({})
      .expect(201);
    expect(openNotify.body).toEqual({ sent: 3, queued: 0, skipped: 1 });

    // Reenvio individual e em lote antes do sorteio -> 400
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/participants/${pA.id}/whatsapp/resend-draw`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(400);
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/whatsapp/resend-draw-pending`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(400);

    // Sorteia simulando 1 falha pontual -> 3 ficam com drawWhatsappSent=true e 1 pendente!
    sendSpy.mockClear();
    sendSpy.mockResolvedValueOnce(false);
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/draw`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({})
      .expect(201);
    expect(sendSpy).toHaveBeenCalledTimes(4);
    const drawnTexts = sendSpy.mock.calls.map(([, text]) => text);
    for (const text of drawnTexts) {
      expect(text).toContain('Você tirou:');
      expect(text).toContain('🎁 *');
      expect(text).not.toContain('descobrir quem você tirou');
    }
    const msgForConvidadoA = drawnTexts.find((t) => t.includes('🎁 *Convidado A Edit*'));
    expect(msgForConvidadoA).toContain('Gosto de livros');
    expect(msgForConvidadoA).toContain('apenas uma sugestão');

    const afterDrawDetail = await http()
      .get(`/api/v1/secret-santa/groups/${groupId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    const sentCount = (
      afterDrawDetail.body.participants as Array<{ drawWhatsappSent: boolean }>
    ).filter((p) => p.drawWhatsappSent).length;
    expect(sentCount).toBe(3);

    // Reenvio em lote envia SOMENTE para o 1 participante que ainda não recebeu!
    sendSpy.mockClear();
    const resendPending = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/whatsapp/resend-draw-pending`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(201);
    expect(resendPending.body).toEqual({ sent: 1, queued: 0, skipped: 0 });
    expect(sendSpy).toHaveBeenCalledTimes(1);

    // Sem mais pendentes -> resend-draw-pending retorna tudo zerado
    sendSpy.mockClear();
    const resendPendingAgain = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/whatsapp/resend-draw-pending`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(201);
    expect(resendPendingAgain.body).toEqual({ sent: 0, queued: 0, skipped: 0 });
    expect(sendSpy).toHaveBeenCalledTimes(0);

    // Reenvio individual instantâneo do resultado pelo organizador (sem vazar quem tirou no body!)
    sendSpy.mockClear();
    const resendOk = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/participants/${pA.id}/whatsapp/resend-draw`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(201);
    expect(resendOk.body).toEqual({ sent: true, chatId: '5515999000002@c.us' });
    expect(sendSpy).toHaveBeenCalledTimes(1);
    expect(sendSpy.mock.calls[0][1]).toContain('Você tirou:');
    expect(sendSpy.mock.calls[0][1]).toContain('🎁 *');
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/participants/${pA.id}/whatsapp/resend-draw`)
      .set('Authorization', `Bearer ${member.token}`)
      .expect(403);
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/draw`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({})
      .expect(400);
    await http()
      .delete(`/api/v1/secret-santa/groups/${groupId}/participants/${pA.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(400);
    await http()
      .post(`/api/v1/secret-santa/invite/${code}/guest-join`)
      .send({ displayName: 'Atrasado' })
      .expect(400);

    // Todos revelam para descobrirmos quem tirou o convidado A e testar answerGuestQuestion!
    const rOwner = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/reveal`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(201);
    const rMember = await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/reveal`)
      .set('Authorization', `Bearer ${member.token}`)
      .expect(201);
    const rGuestB = await http()
      .post(`/api/v1/secret-santa/guest/${claimB.body.guestToken}/reveal`)
      .expect(201);

    sendSpy.mockClear();
    let qForAId: string;
    if (rOwner.body.assignedTo.id === pA.id) {
      qForAId = (
        await http()
          .post(`/api/v1/secret-santa/groups/${groupId}/questions`)
          .set('Authorization', `Bearer ${owner.token}`)
          .send({ question: 'Qual autor?' })
          .expect(201)
      ).body.id;
    } else if (rMember.body.assignedTo.id === pA.id) {
      qForAId = (
        await http()
          .post(`/api/v1/secret-santa/groups/${groupId}/questions`)
          .set('Authorization', `Bearer ${member.token}`)
          .send({ question: 'Qual autor?' })
          .expect(201)
      ).body.id;
    } else {
      expect(rGuestB.body.assignedTo.id).toBe(pA.id);
      qForAId = (
        await http()
          .post(`/api/v1/secret-santa/guest/${claimB.body.guestToken}/questions`)
          .send({ question: 'Qual autor?' })
          .expect(201)
      ).body.id;
    }

    // Convidado A responde pergunta anônima via rota de convidado (dispara WhatsApp de pergunta + resposta)!
    const guestAnswer = await http()
      .post(`/api/v1/secret-santa/guest/${tokenA}/questions/${qForAId}/answer`)
      .set('x-guest-pin-token', pinA.body.pinSessionToken)
      .send({ answer: 'Qualquer ficção científica!' })
      .expect(201);
    expect(guestAnswer.body.answer).toBe('Qualquer ficção científica!');
    expect(sendSpy).toHaveBeenCalledTimes(2);
    expect(sendSpy.mock.calls[0][1]).toContain('Oi, Convidado A Edit!');

    // Participante sem WhatsApp ativo -> resend-draw retorna 400
    await http()
      .patch(`/api/v1/secret-santa/groups/${groupId}/participants/${pB.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ whatsappPhone: '15999000099' })
      .expect(200);
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/participants/${pB.id}/whatsapp/resend-draw`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(400);

    enabledSpy.mockRestore();
    secretSpy.mockRestore();
    sendSpy.mockRestore();

    // Bot WhatsApp desligado -> notify, resend-draw e resend-draw-pending retornam 400
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/whatsapp/notify`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({})
      .expect(400);
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/participants/${pA.id}/whatsapp/resend-draw`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(400);
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/whatsapp/resend-draw-pending`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(400);

    // Finaliza grupo -> não permite adicionar participante nem refazer sorteio
    await http()
      .patch(`/api/v1/secret-santa/groups/${groupId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ status: 'finished' })
      .expect(200);
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/participants`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ participants: [{ displayName: 'Depois' }] })
      .expect(400);
    await http()
      .post(`/api/v1/secret-santa/groups/${groupId}/redraw`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({})
      .expect(400);
  });
});
