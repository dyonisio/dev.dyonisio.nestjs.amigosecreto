import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../../api/client';
import { useAuth } from '../../auth/AuthProvider';
import { Icon, ProductMark } from '../../components/Icon';
import {
  Badge,
  ErrorAlert,
  Field,
  FormError,
  Preferences,
  SuccessAlert,
} from '../../components/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { useAction, useQuery } from '../../lib/hooks';
import {
  AnonymousQuestionsPanel,
  ComicPublicBanner,
  copyToClipboard,
  GiftPreferencesForm,
  GroupMetaLine,
  RevealCard,
  saveGuestAccess,
  StatusBadge,
  ThemeBadge,
  WhatsappOptInCard,
} from './SecretSantaShared';

const pinStorageKey = (token: string) => `papelzin.pin.${token}`;

function loadPinToken(token: string | undefined): string | null {
  if (!token) return null;
  try {
    return sessionStorage.getItem(pinStorageKey(token));
  } catch {
    return null;
  }
}

export function GuestPortalPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { m, f } = useI18n();
  const { user } = useAuth();

  const [pinSession, setPinSession] = useState<string | null>(() => loadPinToken(token));
  const [pinInput, setPinInput] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinSaved, setPinSaved] = useState(false);

  // Banner amigável de vínculo de e-mail e celular
  const [emailInput, setEmailInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [emailLinkedNotice, setEmailLinkedNotice] = useState<string | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [editingContact, setEditingContact] = useState(false);
  const [copiedSelfLink, setCopiedSelfLink] = useState(false);

  const pinHeaders = pinSession ? { 'x-guest-pin-token': pinSession } : undefined;

  const portalQuery = useQuery(
    () =>
      api.GET('/api/v1/secret-santa/guest/{token}', {
        params: { path: { token: token! }, header: pinHeaders },
      }),
    [token, pinSession],
  );

  const questionsQuery = useQuery(
    () =>
      portalQuery.data?.unlocked && portalQuery.data.group.status !== 'open'
        ? api.GET('/api/v1/secret-santa/guest/{token}/questions', {
            params: { path: { token: token! }, header: pinHeaders },
          })
        : Promise.resolve({ data: { sent: [], received: [] }, error: undefined }),
    [token, pinSession, portalQuery.data?.unlocked, portalQuery.data?.group.status],
  );

  const pinAction = useAction();
  const emailAction = useAction();
  const linkAccountAction = useAction();

  const savePinToken = (next: string) => {
    setPinSession(next);
    if (token) {
      try {
        sessionStorage.setItem(pinStorageKey(token), next);
      } catch {
        // ignore
      }
    }
  };

  const unlockWithPin = (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    void pinAction.run(async () => {
      const { data, error } = await api.POST('/api/v1/secret-santa/guest/{token}/pin/verify', {
        params: { path: { token } },
        body: { pin: pinInput.trim() },
      });
      if (error || !data) throw error;
      setPinInput('');
      savePinToken(data.pinSessionToken);
    });
  };

  const createPin = (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setPinSaved(false);
    void pinAction.run(async () => {
      const { data, error } = await api.POST('/api/v1/secret-santa/guest/{token}/pin', {
        params: { path: { token } },
        body: { pin: newPin.trim() },
      });
      if (error || !data) throw error;
      setNewPin('');
      setPinSaved(true);
      savePinToken(data.pinSessionToken);
    });
  };

  const saveGuestEmail = (e: FormEvent) => {
    e.preventDefault();
    if (!token || !emailInput.trim()) return;
    setEmailLinkedNotice(null);
    void emailAction.run(async () => {
      const { data, error } = await api.POST('/api/v1/secret-santa/guest/{token}/link-email', {
        params: { path: { token }, header: pinHeaders },
        body: {
          email: emailInput.trim(),
          whatsappPhone: phoneInput.trim() || null,
          sendEmail: true,
        },
      });
      if (error || !data) throw error;
      setEmailLinkedNotice(f(m.secretSanta.guest.emailSaved, { email: data.email }));
      setEditingContact(false);
      portalQuery.reload();
    });
  };

  const linkToCurrentAccount = () => {
    if (!token) return;
    void linkAccountAction.run(async () => {
      const { data, error } = await api.POST('/api/v1/secret-santa/guest/{token}/link-account', {
        params: { path: { token }, header: pinHeaders },
      });
      if (error || !data) throw error;
      navigate(`/groups/${data.id}`);
    });
  };

  const portal = portalQuery.data;

  // Salva o acesso neste navegador para que, se abrir o link geral do grupo depois, entre em 1 clique
  useEffect(() => {
    if (token && portal?.unlocked && portal.participant) {
      saveGuestAccess(portal.group.id, {
        token,
        displayName: portal.participant.displayName,
        participantId: portal.participant.id,
      });
    }
  }, [token, portal?.unlocked, portal?.group.id, portal?.participant]);

  return (
    <div className="ss-public-shell">
      <ComicPublicBanner />
      <div className="ss-public-top">
        <Link to="/" className="brand" style={{ padding: 0 }}>
          <ProductMark size={24} />
          <span>{m.appName}</span>
        </Link>
      </div>

      <main className="ss-public-card">
        {portalQuery.loading && !portal && <p className="muted">{m.common.loading}</p>}
        <ErrorAlert error={portalQuery.error} />

        {portal && (
          <>
            <h1 style={{ margin: '0 0 8px' }}>{portal.group.name}</h1>
            <div className="ss-badges" style={{ marginBottom: 10 }}>
              <ThemeBadge theme={portal.group.theme} />
              <StatusBadge status={portal.group.status} />
            </div>
            <GroupMetaLine
              eventDate={portal.group.eventDate}
              eventLocation={portal.group.eventLocation}
              budgetMinCents={portal.group.budgetMinCents}
              budgetMaxCents={portal.group.budgetMaxCents}
            />

            {portal.claimStatus === 'pending' && (
              <section className="ss-slip" style={{ marginTop: 20 }}>
                <h2>{m.secretSanta.guest.pendingTitle}</h2>
                <p className="muted">{m.secretSanta.guest.pendingText}</p>
                <div className="panel-actions" style={{ justifyContent: 'center', marginTop: 14 }}>
                  <button type="button" onClick={() => portalQuery.reload()}>
                    {m.secretSanta.guest.refresh}
                  </button>
                </div>
              </section>
            )}

            {portal.claimStatus !== 'pending' && portal.requiresPin && !portal.unlocked && (
              <section className="card" style={{ marginTop: 20, maxWidth: 420 }}>
                <h2>
                  <Icon name="key" /> {m.secretSanta.guest.pinTitle}
                </h2>
                <p className="muted">{m.secretSanta.guest.pinHelp}</p>
                <form onSubmit={unlockWithPin} noValidate>
                  <Field
                    label={m.secretSanta.guest.pinLabel}
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    required
                  />
                  <FormError error={pinAction.error} />
                  <button type="submit" disabled={pinAction.busy || pinInput.trim().length < 4}>
                    {m.secretSanta.guest.pinSubmit}
                  </button>
                </form>
              </section>
            )}

            {portal.unlocked &&
              portal.participant &&
              (() => {
                const hasSavedEmail = Boolean(portal.participant.contactEmail);
                const showEmailBanner =
                  portal.shouldPromptEmailLink &&
                  (editingContact || (!hasSavedEmail && !bannerDismissed));

                return (
                  <div style={{ display: 'grid', gap: 20, marginTop: 18 }}>
                    {emailLinkedNotice && !showEmailBanner && (
                      <SuccessAlert>{emailLinkedNotice}</SuccessAlert>
                    )}

                    {showEmailBanner && (
                      <section
                        className="ss-banner"
                        aria-label={m.secretSanta.guest.emailBannerTitle}
                      >
                        <div className="ss-banner-head">
                          <div>
                            <h3>{m.secretSanta.guest.emailBannerTitle}</h3>
                            <p>{m.secretSanta.guest.emailBannerText}</p>
                          </div>
                          <button
                            type="button"
                            className="ghost"
                            aria-label={m.common.close}
                            onClick={() => {
                              setBannerDismissed(true);
                              setEditingContact(false);
                            }}
                          >
                            <Icon name="close" />
                          </button>
                        </div>

                        {user ? (
                          <div>
                            <ErrorAlert error={linkAccountAction.error} />
                            <button
                              type="button"
                              disabled={linkAccountAction.busy}
                              onClick={linkToCurrentAccount}
                            >
                              {f(m.secretSanta.guest.linkLoggedInButton, { email: user.email })}
                            </button>
                          </div>
                        ) : (
                          <>
                            <form className="ss-inline-form" onSubmit={saveGuestEmail} noValidate>
                              <input
                                type="email"
                                value={emailInput}
                                onChange={(e) => setEmailInput(e.target.value)}
                                placeholder={
                                  portal.participant.contactEmail ??
                                  m.secretSanta.guest.emailPlaceholder
                                }
                                aria-label={m.common.email}
                                required
                              />
                              <input
                                type="tel"
                                value={phoneInput}
                                onChange={(e) => setPhoneInput(e.target.value)}
                                placeholder={
                                  portal.participant.whatsappPhone ??
                                  m.secretSanta.fields.whatsappPhonePlaceholder
                                }
                                aria-label={m.secretSanta.fields.whatsappPhone}
                              />
                              <button
                                type="submit"
                                disabled={emailAction.busy || !emailInput.trim()}
                              >
                                {m.secretSanta.guest.saveEmailButton}
                              </button>
                            </form>
                            <FormError error={emailAction.error} />
                            {emailLinkedNotice && <SuccessAlert>{emailLinkedNotice}</SuccessAlert>}
                            <div className="panel-actions start" style={{ flexWrap: 'wrap' }}>
                              <Link
                                className="button ghost"
                                to={`/login?redirect=${encodeURIComponent(`/p/${token}`)}`}
                              >
                                {m.secretSanta.guest.signInToLink}
                              </Link>
                              <Link
                                className="button ghost"
                                to={`/register?redirect=${encodeURIComponent(`/p/${token}`)}`}
                              >
                                {m.secretSanta.guest.createAccountToLink}
                              </Link>
                            </div>
                          </>
                        )}
                      </section>
                    )}

                    {!showEmailBanner && (hasSavedEmail || portal.participant.whatsappOptedIn) && (
                      <div className="ss-status-strip is-active">
                        <span className="ss-status-strip-main">
                          {hasSavedEmail && (
                            <Badge tone="success">✓ {m.secretSanta.guest.savedStripEmail}</Badge>
                          )}
                          {portal.participant.whatsappOptedIn && (
                            <Badge tone="success">
                              ✓ {m.secretSanta.manage.whatsappActiveBadge}
                            </Badge>
                          )}
                        </span>
                        {portal.shouldPromptEmailLink && (
                          <button
                            type="button"
                            className="ghost"
                            onClick={() => {
                              setEmailInput(portal.participant?.contactEmail ?? '');
                              setPhoneInput(portal.participant?.whatsappPhone ?? '');
                              setEditingContact(true);
                            }}
                          >
                            {m.secretSanta.guest.savedStripEdit}
                          </button>
                        )}
                      </div>
                    )}

                    <WhatsappOptInCard
                      botEnabled={portal.group.whatsappBotEnabled}
                      participant={portal.participant}
                      hideWhenActive
                      onRequestOptIn={async (whatsappPhone) => {
                        const { data, error } = await api.POST(
                          '/api/v1/secret-santa/guest/{token}/whatsapp/opt-in',
                          {
                            params: { path: { token: token! }, header: pinHeaders },
                            body: { whatsappPhone: whatsappPhone ?? null },
                          },
                        );
                        if (error || !data) throw error;
                        return data;
                      }}
                      onRefresh={() => portalQuery.reload()}
                    />

                    <RevealCard
                      status={portal.group.status}
                      participant={portal.participant}
                      onReveal={async () => {
                        const { data, error } = await api.POST(
                          '/api/v1/secret-santa/guest/{token}/reveal',
                          { params: { path: { token: token! }, header: pinHeaders } },
                        );
                        if (error || !data) throw error;
                        portalQuery.setData((prev) =>
                          prev ? { ...prev, participant: data } : prev,
                        );
                      }}
                      onToggleBought={async (giftBought) => {
                        const { data, error } = await api.PATCH(
                          '/api/v1/secret-santa/guest/{token}/gift-status',
                          {
                            params: { path: { token: token! }, header: pinHeaders },
                            body: { giftBought },
                          },
                        );
                        if (error || !data) throw error;
                        portalQuery.setData((prev) =>
                          prev ? { ...prev, participant: data } : prev,
                        );
                      }}
                    />

                    {portal.group.status !== 'open' &&
                      (questionsQuery.data?.received.filter((q) => !q.answer).length ?? 0) > 0 && (
                        <section className="ss-banner" style={{ marginBottom: 0 }}>
                          <div className="ss-banner-head">
                            <div>
                              <h3>
                                {f(m.secretSanta.questions.unansweredBanner, {
                                  n: String(
                                    questionsQuery.data!.received.filter((q) => !q.answer).length,
                                  ),
                                })}
                              </h3>
                              <p>{m.secretSanta.questions.receivedHelp}</p>
                            </div>
                            <a className="button primary" href="#perguntas-anonimas">
                              <Icon name="message" /> {m.secretSanta.questions.jumpToAnswer}
                            </a>
                          </div>
                        </section>
                      )}

                    <GiftPreferencesForm
                      theme={portal.group.theme}
                      giftFields={portal.group.giftFields}
                      participant={portal.participant}
                      onSave={async (payload) => {
                        const { data, error } = await api.PATCH(
                          '/api/v1/secret-santa/guest/{token}/preferences',
                          {
                            params: { path: { token: token! }, header: pinHeaders },
                            body: payload,
                          },
                        );
                        if (error || !data) throw error;
                        portalQuery.setData((prev) =>
                          prev ? { ...prev, participant: data } : prev,
                        );
                      }}
                    />

                    {portal.group.status !== 'open' && (
                      <div id="perguntas-anonimas">
                        <AnonymousQuestionsPanel
                          revealed={portal.participant.revealed}
                          assignedTargetName={portal.participant.assignedTo?.displayName ?? null}
                          questions={questionsQuery.data ?? { sent: [], received: [] }}
                          onAsk={async (question) => {
                            const { error } = await api.POST(
                              '/api/v1/secret-santa/guest/{token}/questions',
                              {
                                params: { path: { token: token! }, header: pinHeaders },
                                body: { question },
                              },
                            );
                            if (error) throw error;
                            questionsQuery.reload();
                          }}
                          onAnswer={async (qid, answer) => {
                            const { error } = await api.POST(
                              '/api/v1/secret-santa/guest/{token}/questions/{qid}/answer',
                              {
                                params: { path: { token: token!, qid }, header: pinHeaders },
                                body: { answer },
                              },
                            );
                            if (error) throw error;
                            questionsQuery.reload();
                          }}
                        />
                      </div>
                    )}

                    {!portal.participant.hasPin && (
                      <section className="card">
                        <h3>
                          <Icon name="key" /> {m.secretSanta.guest.setPinTitle}
                        </h3>
                        <p className="muted">{m.secretSanta.guest.setPinHelp}</p>
                        <form className="ss-inline-form" onSubmit={createPin} noValidate>
                          <input
                            type="password"
                            inputMode="numeric"
                            maxLength={6}
                            value={newPin}
                            onChange={(e) => setNewPin(e.target.value)}
                            placeholder="1234"
                            aria-label={m.secretSanta.guest.pinLabel}
                          />
                          <button
                            type="submit"
                            disabled={pinAction.busy || newPin.trim().length < 4}
                          >
                            {m.secretSanta.guest.setPinButton}
                          </button>
                        </form>
                        <FormError error={pinAction.error} />
                        {pinSaved && <SuccessAlert>{m.secretSanta.guest.pinSaved}</SuccessAlert>}
                      </section>
                    )}

                    <div style={{ display: 'grid', gap: 8, justifyItems: 'center' }}>
                      <button
                        type="button"
                        className="ghost"
                        onClick={() =>
                          void copyToClipboard(window.location.href).then(
                            (ok) => ok && setCopiedSelfLink(true),
                          )
                        }
                      >
                        <Icon name="copy" />{' '}
                        {copiedSelfLink ? m.security.copied : m.secretSanta.guest.copyMyLink}
                      </button>
                      <p className="muted" style={{ fontSize: 12, textAlign: 'center', margin: 0 }}>
                        {m.secretSanta.guest.bookmarkTip}
                      </p>
                    </div>
                  </div>
                );
              })()}
          </>
        )}
      </main>
      <footer className="ss-public-footer">
        <Preferences />
      </footer>
    </div>
  );
}
