import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../../api/client';
import type { components } from '../../api/schema';
import { useAuth } from '../../auth/AuthProvider';
import { Icon, ProductMark } from '../../components/Icon';
import { Badge, ErrorAlert, Field, FormError, Modal, Preferences } from '../../components/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { useAction, useQuery } from '../../lib/hooks';
import {
  ComicPublicBanner,
  GroupMetaLine,
  loadGuestAccess,
  saveGuestAccess,
  StatusBadge,
  ThemeBadge,
} from './SecretSantaShared';

type UnclaimedParticipant = components['schemas']['PublicUnclaimedParticipantDto'];

export function InvitePage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const { m, f } = useI18n();
  const { user } = useAuth();

  const q = useQuery(
    () => api.GET('/api/v1/secret-santa/invite/{code}', { params: { path: { code: code! } } }),
    [code],
  );
  const action = useAction();

  const [claiming, setClaiming] = useState<UnclaimedParticipant | null>(null);
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');

  // Auto-inscrição
  const [joinName, setJoinName] = useState(user?.name ?? '');
  const [joinNickname, setJoinNickname] = useState('');
  const [joinEmail, setJoinEmail] = useState('');
  const [joinPhone, setJoinPhone] = useState('');

  const group = q.data;
  const savedGuest = group ? loadGuestAccess(group.id) : null;

  const submitClaimAsUser = () => {
    if (!claiming || !code) return;
    void action.run(async () => {
      const { data, error } = await api.POST('/api/v1/secret-santa/invite/{code}/claim/{pid}', {
        params: { path: { code, pid: claiming.id } },
        body: { note: null },
      });
      if (error || !data) throw error;
      navigate(`/groups/${data.groupId}`);
    });
  };

  const submitClaimAsGuest = (e: FormEvent) => {
    e.preventDefault();
    if (!claiming || !code) return;
    void action.run(async () => {
      const { data, error } = await api.POST(
        '/api/v1/secret-santa/invite/{code}/guest-claim/{pid}',
        {
          params: { path: { code, pid: claiming.id } },
          body: {
            note: null,
            email: guestEmail.trim() || null,
            whatsappPhone: guestPhone.trim() || null,
          },
        },
      );
      if (error || !data || !data.guestToken) throw error;
      saveGuestAccess(data.groupId, {
        token: data.guestToken,
        displayName: claiming.displayName,
        participantId: data.participantId,
      });
      setClaiming(null);
      navigate(`/p/${data.guestToken}`);
    });
  };

  const submitJoin = (e: FormEvent) => {
    e.preventDefault();
    if (!code) return;
    void action.run(async () => {
      if (user) {
        const { data, error } = await api.POST('/api/v1/secret-santa/invite/{code}/join', {
          params: { path: { code } },
          body: {
            displayName: joinName.trim() || user.name,
            nickname: joinNickname.trim() || null,
          },
        });
        if (error || !data) throw error;
        navigate(`/groups/${data.groupId}`);
      } else {
        if (!joinName.trim()) return;
        const { data, error } = await api.POST('/api/v1/secret-santa/invite/{code}/guest-join', {
          params: { path: { code } },
          body: {
            displayName: joinName.trim(),
            nickname: joinNickname.trim() || null,
            email: joinEmail.trim() || null,
            whatsappPhone: joinPhone.trim() || null,
          },
        });
        if (error || !data || !data.guestToken) throw error;
        saveGuestAccess(data.groupId, {
          token: data.guestToken,
          displayName: joinName.trim(),
          participantId: data.participantId,
        });
        navigate(`/p/${data.guestToken}`);
      }
    });
  };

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
        {q.loading && !group && <p className="muted">{m.common.loading}</p>}
        <ErrorAlert error={q.error} />

        {group && (
          <>
            <p className="muted" style={{ margin: '0 0 6px' }}>
              {m.secretSanta.invite.title}
            </p>
            <h1 style={{ margin: '0 0 10px' }}>{group.name}</h1>
            <div className="ss-badges" style={{ marginBottom: 12 }}>
              <ThemeBadge theme={group.theme} />
              <StatusBadge status={group.status} />
            </div>
            <GroupMetaLine
              eventDate={group.eventDate}
              eventLocation={group.eventLocation}
              budgetMinCents={group.budgetMinCents}
              budgetMaxCents={group.budgetMaxCents}
            />
            {group.description && <p>{group.description}</p>}

            {savedGuest && (
              <section className="ss-banner" style={{ marginTop: 18 }}>
                <div className="ss-banner-head">
                  <div>
                    <h3>
                      {f(m.secretSanta.invite.savedAccessTitle, { name: savedGuest.displayName })}
                    </h3>
                    <p>{m.secretSanta.invite.savedAccessText}</p>
                  </div>
                </div>
                <div className="panel-actions start">
                  <Link className="button primary" to={`/p/${savedGuest.token}`}>
                    <Icon name="gift" /> {m.secretSanta.invite.openMySlip}
                  </Link>
                </div>
              </section>
            )}

            <section style={{ marginTop: 24 }}>
              <h2>{m.secretSanta.invite.pickYourName}</h2>
              <p className="muted">{m.secretSanta.invite.pickYourNameHelp}</p>

              {group.unclaimedParticipants.length === 0 ? (
                <p className="muted">{m.secretSanta.invite.noUnclaimed}</p>
              ) : (
                <ul className="rows">
                  {group.unclaimedParticipants.map((p) => (
                    <li key={p.id}>
                      <div className="row-main">
                        <span className="row-title">
                          {p.displayName}
                          {p.nickname ? ` (${p.nickname})` : ''}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="primary"
                        onClick={() => {
                          action.setError(null);
                          setGuestEmail('');
                          setGuestPhone('');
                          setClaiming(p);
                        }}
                      >
                        {m.secretSanta.invite.thatsMe}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {group.claimedParticipants && group.claimedParticipants.length > 0 && (
              <section
                style={{
                  marginTop: 24,
                  paddingTop: 18,
                  borderTop: '2px dashed var(--border)',
                }}
              >
                <h3>
                  {f(m.secretSanta.invite.claimedTitle, {
                    n: String(group.claimedParticipants.length),
                  })}
                </h3>
                <p className="muted" style={{ marginTop: 4 }}>
                  {m.secretSanta.invite.claimedHelp}
                </p>
                <div className="ss-claimed-list">
                  {group.claimedParticipants.map((p) => (
                    <Badge key={p.id} tone="success">
                      ✓ {p.displayName}
                      {p.nickname ? ` (${p.nickname})` : ''}
                    </Badge>
                  ))}
                </div>
              </section>
            )}

            {group.allowSelfJoin && group.status === 'open' && (
              <section
                style={{
                  marginTop: 28,
                  paddingTop: 20,
                  borderTop: '1px solid var(--border)',
                }}
              >
                <h2>{m.secretSanta.invite.joinTitle}</h2>
                <form onSubmit={submitJoin} noValidate>
                  <div className="ss-form-row">
                    <Field
                      label={m.secretSanta.fields.displayName}
                      value={joinName}
                      onChange={(e) => setJoinName(e.target.value)}
                      required
                    />
                    <Field
                      label={m.secretSanta.fields.nickname}
                      value={joinNickname}
                      onChange={(e) => setJoinNickname(e.target.value)}
                    />
                    {!user && (
                      <>
                        <Field
                          label={m.secretSanta.invite.claimEmailLabel}
                          type="email"
                          value={joinEmail}
                          onChange={(e) => setJoinEmail(e.target.value)}
                        />
                        <Field
                          label={m.secretSanta.fields.whatsappPhone}
                          type="tel"
                          placeholder={m.secretSanta.fields.whatsappPhonePlaceholder}
                          value={joinPhone}
                          onChange={(e) => setJoinPhone(e.target.value)}
                        />
                      </>
                    )}
                  </div>
                  <FormError error={action.error} />
                  <div className="panel-actions start">
                    <button type="submit" disabled={action.busy || !joinName.trim()}>
                      {user
                        ? m.secretSanta.invite.joinWithAccount
                        : m.secretSanta.invite.joinAsGuest}
                    </button>
                    {!user && (
                      <Link
                        className="button ghost"
                        to={`/login?redirect=${encodeURIComponent(`/c/${code}`)}`}
                      >
                        {m.secretSanta.invite.claimWithAccount}
                      </Link>
                    )}
                  </div>
                </form>
              </section>
            )}
          </>
        )}
      </main>

      {claiming && (
        <Modal
          title={f(m.secretSanta.invite.claimModalTitle, { name: claiming.displayName })}
          onClose={() => setClaiming(null)}
        >
          <form onSubmit={submitClaimAsGuest} noValidate>
            <p className="muted" style={{ marginTop: 0 }}>
              {m.secretSanta.invite.claimInstantHint}
            </p>
            {!user && (
              <>
                <Field
                  label={m.secretSanta.invite.claimEmailLabel}
                  type="email"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                />
                <Field
                  label={m.secretSanta.fields.whatsappPhone}
                  type="tel"
                  placeholder={m.secretSanta.fields.whatsappPhonePlaceholder}
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                />
              </>
            )}
            <FormError error={action.error} />

            <div className="panel-actions start" style={{ flexWrap: 'wrap', marginTop: 14 }}>
              {user ? (
                <button
                  type="button"
                  className="primary"
                  disabled={action.busy}
                  onClick={submitClaimAsUser}
                >
                  {f(m.secretSanta.invite.claimAsLoggedIn, { email: user.email })}
                </button>
              ) : (
                <>
                  <button type="submit" className="primary" disabled={action.busy}>
                    {m.secretSanta.invite.claimAsGuest}
                  </button>
                  <Link
                    className="button ghost"
                    to={`/login?redirect=${encodeURIComponent(`/c/${code}`)}`}
                  >
                    {m.secretSanta.invite.claimWithAccount}
                  </Link>
                </>
              )}
              <button type="button" className="ghost" onClick={() => setClaiming(null)}>
                {m.common.cancel}
              </button>
            </div>
          </form>
        </Modal>
      )}

      <footer className="ss-public-footer">
        <Preferences />
      </footer>
    </div>
  );
}
