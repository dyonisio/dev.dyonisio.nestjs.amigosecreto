import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../../api/client';
import type { components } from '../../api/schema';
import { useAuth } from '../../auth/AuthProvider';
import { ProductMark } from '../../components/Icon';
import {
  ErrorAlert,
  Field,
  FormError,
  Modal,
  Preferences,
  SuccessAlert,
} from '../../components/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { useAction, useQuery } from '../../lib/hooks';
import { ComicPublicBanner, GroupMetaLine, StatusBadge, ThemeBadge } from './SecretSantaShared';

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
  const [note, setNote] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [pendingResult, setPendingResult] = useState<{ guestToken: string | null } | null>(null);

  // Auto-inscrição
  const [joinName, setJoinName] = useState(user?.name ?? '');
  const [joinNickname, setJoinNickname] = useState('');
  const [joinEmail, setJoinEmail] = useState('');

  const group = q.data;

  const submitClaimAsUser = () => {
    if (!claiming || !code) return;
    void action.run(async () => {
      const { data, error } = await api.POST('/api/v1/secret-santa/invite/{code}/claim/{pid}', {
        params: { path: { code, pid: claiming.id } },
        body: { note: note.trim() || null },
      });
      if (error || !data) throw error;
      if (data.status === 'claimed') {
        navigate(`/groups/${data.groupId}`);
      } else {
        setClaiming(null);
        setPendingResult({ guestToken: null });
        q.reload();
      }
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
          body: { note: note.trim() || null, email: guestEmail.trim() || null },
        },
      );
      if (error || !data) throw error;
      if (data.guestToken) {
        try {
          localStorage.setItem(`papelzin.guest.${data.groupId}`, data.guestToken);
        } catch {
          // ignore storage quota errors
        }
      }
      setClaiming(null);
      setPendingResult({ guestToken: data.guestToken });
      q.reload();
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
          },
        });
        if (error || !data || !data.guestToken) throw error;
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
        <Preferences />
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

            {pendingResult && (
              <div style={{ margin: '18px 0' }}>
                <SuccessAlert>
                  <strong>{m.secretSanta.invite.claimPendingTitle}</strong>{' '}
                  {m.secretSanta.invite.claimPendingText}
                </SuccessAlert>
                {pendingResult.guestToken && (
                  <div className="panel-actions start" style={{ marginTop: 10 }}>
                    <Link className="button" to={`/p/${pendingResult.guestToken}`}>
                      {m.secretSanta.invite.openMyGuestPage}
                    </Link>
                  </div>
                )}
              </div>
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
                          setNote('');
                          setGuestEmail('');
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
                      <Field
                        label={m.secretSanta.invite.claimEmailLabel}
                        type="email"
                        value={joinEmail}
                        onChange={(e) => setJoinEmail(e.target.value)}
                      />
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
            <Field
              label={m.secretSanta.invite.claimNoteLabel}
              placeholder={m.secretSanta.invite.claimNotePlaceholder}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            {!user && (
              <Field
                label={m.secretSanta.invite.claimEmailLabel}
                type="email"
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
              />
            )}
            <FormError error={action.error} />

            <div className="panel-actions start" style={{ flexWrap: 'wrap', marginTop: 14 }}>
              {user ? (
                <button type="button" disabled={action.busy} onClick={submitClaimAsUser}>
                  {f(m.secretSanta.invite.claimAsLoggedIn, { email: user.email })}
                </button>
              ) : (
                <>
                  <button type="submit" disabled={action.busy}>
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
    </div>
  );
}
