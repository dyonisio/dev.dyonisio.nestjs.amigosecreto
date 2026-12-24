import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { json } from '../../test/fetch-mock';
import { lastBody, makeUser, renderApp } from '../../test/render';

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
  localStorage.clear();
});

const havaianasFields = [
  { key: 'shoeSize', enabled: true, required: true },
  { key: 'style', enabled: true, required: false },
  { key: 'favoriteColors', enabled: true, required: false },
  { key: 'avoidColors', enabled: true, required: false },
  { key: 'notes', enabled: true, required: false },
];

describe('Papelzin (Amigo Secreto / Amigo Havaiana)', () => {
  it('cria grupo Amigo Havaiana e redireciona para o detalhe', async () => {
    const detail = {
      id: '11111111-1111-4111-8111-222222222222',
      name: 'Amigo Havaiana 2026',
      description: 'Chinelo novo!',
      theme: 'havaianas',
      status: 'open',
      eventDate: null,
      eventLocation: 'Praia',
      budgetMinCents: 4000,
      budgetMaxCents: 8000,
      inviteCode: 'abc12345',
      inviteUrl: 'http://localhost:5173/c/abc12345',
      allowSelfJoin: true,
      requireGiftInfo: true,
      giftFields: havaianasFields,
      drawnAt: null,
      isOwner: true,
      giftBoughtCount: 0,
      participants: [
        {
          id: 'p-1',
          displayName: 'Jane Doe',
          nickname: null,
          claimStatus: 'claimed',
          hasAccount: true,
          hasEmail: true,
          hasPin: false,
          giftInfoCompleted: false,
          revealed: false,
          isMe: true,
          contactEmail: 'jane@example.com',
          whatsappPhone: null,
          whatsappOptedIn: false,
          whatsappOptInAt: null,
          pendingClaimNote: null,
          pendingClaimEmail: null,
          giftPreferences: {
            shoeSize: null,
            style: null,
            favoriteColors: null,
            avoidColors: null,
            clothingSize: null,
            wishlist: null,
            links: null,
            notes: null,
          },
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      exclusions: [],
      familyGroups: [],
      myParticipant: {
        id: 'p-1',
        displayName: 'Jane Doe',
        nickname: null,
        contactEmail: 'jane@example.com',
        whatsappPhone: null,
        whatsappOptedIn: false,
        whatsappOptInAt: null,
        whatsappOptInCode: null,
        claimStatus: 'claimed',
        hasAccount: true,
        hasPin: false,
        giftPreferences: {
          shoeSize: null,
          style: null,
          favoriteColors: null,
          avoidColors: null,
          clothingSize: null,
          wishlist: null,
          links: null,
          notes: null,
        },
        giftInfoCompleted: false,
        revealed: false,
        revealedAt: null,
        giftBought: false,
        assignedTo: null,
      },
      drawAudit: null,
      whatsappBotEnabled: false,
      whatsappBotPhone: null,
      createdAt: '2026-12-01T00:00:00.000Z',
    };

    const fetch = renderApp('/groups/new', makeUser(), {
      'POST /api/v1/secret-santa/groups': () => json(201, detail),
      [`GET /api/v1/secret-santa/groups/${detail.id}`]: () => json(200, detail),
    });

    await userEvent.type(await screen.findByLabelText('Group name'), 'Amigo Havaiana 2026');
    await userEvent.click(screen.getByRole('button', { name: 'Create group' }));

    expect(await screen.findByRole('heading', { name: 'Amigo Havaiana 2026' })).toBeInTheDocument();
    expect(await lastBody(fetch, 'POST', '/api/v1/secret-santa/groups')).toMatchObject({
      name: 'Amigo Havaiana 2026',
      theme: 'havaianas',
    });
  });

  it('portal do convidado sem cadastro: mostra aviso para vincular e-mail, seleciona numeração da Havaiana e revela quem tirou', async () => {
    let revealed = false;
    const portalBody = () => ({
      requiresPin: false,
      unlocked: true,
      claimStatus: 'claimed',
      shouldPromptEmailLink: true,
      group: {
        id: 'g-1',
        name: 'Amigo Havaiana da Família',
        description: null,
        theme: 'havaianas',
        status: 'drawn',
        eventDate: null,
        eventLocation: null,
        budgetMinCents: 4000,
        budgetMaxCents: 8000,
        giftFields: havaianasFields,
        participantCount: 4,
        whatsappBotEnabled: true,
        whatsappBotPhone: '5515991913590',
      },
      participant: {
        id: 'p-guest',
        displayName: 'Tio Carlos',
        nickname: null,
        contactEmail: null,
        whatsappPhone: null,
        whatsappOptedIn: false,
        whatsappOptInAt: null,
        whatsappOptInCode: null,
        claimStatus: 'claimed',
        hasAccount: false,
        hasPin: false,
        giftPreferences: {
          shoeSize: null,
          style: null,
          favoriteColors: null,
          avoidColors: null,
          clothingSize: null,
          wishlist: null,
          links: null,
          notes: null,
        },
        giftInfoCompleted: false,
        revealed,
        revealedAt: revealed ? '2026-12-23T12:00:00.000Z' : null,
        giftBought: false,
        assignedTo: revealed
          ? {
              id: 'p-target',
              displayName: 'Ana Clara',
              nickname: 'Aninha',
              giftPreferences: {
                shoeSize: '37/38',
                style: 'Slim',
                favoriteColors: 'Rosa',
                avoidColors: null,
                clothingSize: null,
                wishlist: null,
                links: null,
                notes: null,
              },
              giftInfoCompleted: true,
            }
          : null,
      },
    });

    const fetch = renderApp('/p/tok-carlos', makeUser(), {
      'POST /api/v1/auth/refresh': () =>
        json(401, { statusCode: 401, code: 'auth.invalidRefreshToken', message: '' }),
      'GET /api/v1/secret-santa/guest/tok-carlos': () => json(200, portalBody()),
      'GET /api/v1/secret-santa/guest/tok-carlos/questions': () =>
        json(200, { sent: [], received: [] }),
      'POST /api/v1/secret-santa/guest/tok-carlos/link-email': () =>
        json(201, { email: 'carlos@example.com', emailSent: true, accountExists: false }),
      'POST /api/v1/secret-santa/guest/tok-carlos/reveal': () => {
        revealed = true;
        return json(201, portalBody().participant);
      },
    });

    expect(await screen.findByText('Save your draw — link your email')).toBeInTheDocument();

    // Seleciona tamanho Baby (~1 ano) no seletor de numeração
    await userEvent.click(screen.getByRole('tab', { name: /Baby/i }));
    await userEvent.click(screen.getByRole('button', { name: /19.*1 yr/i }));
    expect(screen.getByLabelText('Other size')).toHaveValue('19 (Baby)');

    // Salva e-mail pelo banner
    await userEvent.type(screen.getByLabelText('Email'), 'carlos@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Save email' }));
    expect(await screen.findByText(/carlos@example.com/)).toBeInTheDocument();

    // Clica para sortear/revelar o amigo secreto e vê a numeração da Havaiana!
    await userEvent.click(screen.getByRole('button', { name: /Draw my secret friend/i }));
    const targetName = await screen.findByText('Ana Clara (Aninha)');
    expect(targetName).toBeInTheDocument();
    expect(within(targetName.closest('section')!).getByText('37/38')).toBeInTheDocument();
    expect(
      await lastBody(fetch, 'POST', '/api/v1/secret-santa/guest/tok-carlos/link-email'),
    ).toEqual({
      email: 'carlos@example.com',
      whatsappPhone: null,
      sendEmail: true,
    });
  });

  it('página pública de convite permite clicar em "Sou eu!" sem cadastro, entra direto e salva acesso', async () => {
    const fetch = renderApp('/c/convite-teste', makeUser(), {
      'POST /api/v1/auth/refresh': () =>
        json(401, { statusCode: 401, code: 'auth.invalidRefreshToken', message: '' }),
      'GET /api/v1/secret-santa/invite/convite-teste': () =>
        json(200, {
          id: 'g-1',
          name: 'Amigo Havaiana da Galera',
          description: null,
          theme: 'havaianas',
          status: 'open',
          eventDate: null,
          eventLocation: null,
          budgetMinCents: null,
          budgetMaxCents: null,
          allowSelfJoin: true,
          giftFields: havaianasFields,
          unclaimedParticipants: [{ id: 'p-9', displayName: 'Tio Carlos', nickname: 'Carlão' }],
          claimedParticipants: [{ id: 'p-1', displayName: 'Mãe', nickname: null }],
          totalParticipants: 3,
        }),
      'POST /api/v1/secret-santa/invite/convite-teste/guest-claim/p-9': () =>
        json(201, {
          participantId: 'p-9',
          groupId: 'g-1',
          status: 'claimed',
          guestToken: 'guest-tok-9',
        }),
      'GET /api/v1/secret-santa/guest/guest-tok-9': () =>
        json(200, {
          requiresPin: false,
          unlocked: true,
          claimStatus: 'claimed',
          shouldPromptEmailLink: true,
          group: {
            id: 'g-1',
            name: 'Amigo Havaiana da Galera',
            description: null,
            theme: 'havaianas',
            status: 'open',
            eventDate: null,
            eventLocation: null,
            budgetMinCents: null,
            budgetMaxCents: null,
            giftFields: havaianasFields,
            participantCount: 3,
            whatsappBotEnabled: false,
            whatsappBotPhone: null,
          },
          participant: {
            id: 'p-9',
            displayName: 'Tio Carlos',
            nickname: 'Carlão',
            contactEmail: null,
            whatsappPhone: null,
            whatsappOptedIn: false,
            whatsappOptInAt: null,
            whatsappOptInCode: null,
            claimStatus: 'claimed',
            hasAccount: false,
            hasPin: false,
            giftPreferences: {
              shoeSize: null,
              style: null,
              favoriteColors: null,
              avoidColors: null,
              clothingSize: null,
              wishlist: null,
              links: null,
              notes: null,
            },
            giftInfoCompleted: false,
            revealed: false,
            revealedAt: null,
            giftBought: false,
            assignedTo: null,
          },
        }),
    });

    // Já mostra quem confirmou para ninguém achar que sumiu
    expect(await screen.findByText(/✓ Mãe/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'That’s me!' }));
    await userEvent.click(screen.getByRole('button', { name: 'Enter now without an account' }));

    // Redireciona direto para a página pessoal /p/guest-tok-9 sem precisar de aprovação!
    expect(await screen.findByText('My gift details')).toBeInTheDocument();
    expect(localStorage.getItem('papelzin.guest.v2.g-1')).toContain('guest-tok-9');
    expect(
      await lastBody(fetch, 'POST', '/api/v1/secret-santa/invite/convite-teste/guest-claim/p-9'),
    ).toEqual({
      note: null,
      email: null,
      whatsappPhone: null,
    });
  });
});
