import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, toApiError, type ApiError } from '../../api/client';
import type { components } from '../../api/schema';
import { Icon } from '../../components/Icon';
import {
  Badge,
  Checkbox,
  ConfirmDialog,
  ErrorAlert,
  Field,
  FormError,
  Modal,
  PageHeader,
  SelectField,
  SuccessAlert,
} from '../../components/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { useAction, useQuery } from '../../lib/hooks';
import {
  AnonymousQuestionsPanel,
  copyToClipboard,
  GiftPreferencesForm,
  GroupMetaLine,
  RevealCard,
  SHOE_SIZES,
  StatusBadge,
  ThemeBadge,
  whatsappShareUrl,
} from './SecretSantaShared';

type GroupDetail = components['schemas']['GroupDetailDto'];
type ParticipantSummary = components['schemas']['ParticipantSummaryDto'];
type ParticipantLink = components['schemas']['ParticipantInviteLinkDto'];

export function GroupDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { m, f } = useI18n();

  const groupQuery = useQuery(
    () => api.GET('/api/v1/secret-santa/groups/{id}', { params: { path: { id: id! } } }),
    [id],
  );
  const questionsQuery = useQuery(
    () =>
      groupQuery.data?.myParticipant && groupQuery.data.status !== 'open'
        ? api.GET('/api/v1/secret-santa/groups/{id}/questions', { params: { path: { id: id! } } })
        : Promise.resolve({ data: { sent: [], received: [] }, error: undefined }),
    [id, groupQuery.data?.status, groupQuery.data?.myParticipant?.id],
  );

  const [tab, setTab] = useState<'mySlip' | 'questions' | 'manage' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Adicionar participantes
  const [addMode, setAddMode] = useState<'single' | 'batch'>('single');
  const [newName, setNewName] = useState('');
  const [newNickname, setNewNickname] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [batchNames, setBatchNames] = useState('');

  // Restrições
  const [exA, setExA] = useState('');
  const [exB, setExB] = useState('');
  const [exBidi, setExBidi] = useState(true);

  // Modais
  const [linkModal, setLinkModal] = useState<ParticipantLink | null>(null);
  const [copiedPersonal, setCopiedPersonal] = useState(false);
  const [editTarget, setEditTarget] = useState<ParticipantSummary | null>(null);
  const [editName, setEditName] = useState('');
  const [editNickname, setEditNickname] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editShoeSize, setEditShoeSize] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [forceDrawMessage, setForceDrawMessage] = useState<string | null>(null);
  const [confirmRedraw, setConfirmRedraw] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const action = useAction();

  const group = groupQuery.data;
  const activeTab: 'mySlip' | 'questions' | 'manage' =
    tab ??
    (group?.isOwner && (group.participants.length < 3 || !group.myParticipant)
      ? 'manage'
      : 'mySlip');

  if (groupQuery.loading && !group) {
    return <p className="muted">{m.common.loading}</p>;
  }
  if (!group) {
    return (
      <>
        <ErrorAlert error={groupQuery.error} />
        <p>
          <Link to="/groups">{m.secretSanta.title}</Link>
        </p>
      </>
    );
  }

  const pendingClaims = group.participants.filter((p) => p.claimStatus === 'pending');

  const updateMyParticipant = (next: GroupDetail['myParticipant']) => {
    groupQuery.setData((prev) => (prev ? { ...prev, myParticipant: next } : prev));
  };

  const handleAddSingle = (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setNotice(null);
    void action.run(async () => {
      const { error } = await api.POST('/api/v1/secret-santa/groups/{id}/participants', {
        params: { path: { id: group.id } },
        body: {
          participants: [
            {
              displayName: newName.trim(),
              nickname: newNickname.trim() || null,
              contactEmail: newEmail.trim() || null,
            },
          ],
        },
      });
      if (error) throw error;
      setNewName('');
      setNewNickname('');
      setNewEmail('');
      setNotice(f(m.secretSanta.manage.addedCount, { n: '1' }));
      groupQuery.reload();
    });
  };

  const handleAddBatch = (e: FormEvent) => {
    e.preventDefault();
    const lines = batchNames
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;
    setNotice(null);
    void action.run(async () => {
      const { error } = await api.POST('/api/v1/secret-santa/groups/{id}/participants', {
        params: { path: { id: group.id } },
        body: { participants: lines.map((displayName) => ({ displayName })) },
      });
      if (error) throw error;
      setBatchNames('');
      setNotice(f(m.secretSanta.manage.addedCount, { n: String(lines.length) }));
      groupQuery.reload();
    });
  };

  const openPersonalLink = (p: ParticipantSummary) => {
    setCopiedPersonal(false);
    void action.run(async () => {
      const { data, error } = await api.GET(
        '/api/v1/secret-santa/groups/{id}/participants/{pid}/invite-link',
        { params: { path: { id: group.id, pid: p.id } } },
      );
      if (error || !data) throw error;
      setLinkModal(data);
    });
  };

  const rotatePersonalLink = (pid: string) => {
    setCopiedPersonal(false);
    void action.run(async () => {
      const { data, error } = await api.POST(
        '/api/v1/secret-santa/groups/{id}/participants/{pid}/rotate-link',
        { params: { path: { id: group.id, pid } } },
      );
      if (error || !data) throw error;
      setLinkModal(data);
      groupQuery.reload();
    });
  };

  const openEditParticipant = (p: ParticipantSummary) => {
    setEditTarget(p);
    setEditName(p.displayName);
    setEditNickname(p.nickname ?? '');
    setEditEmail(p.contactEmail ?? '');
    setEditShoeSize(p.giftPreferences?.shoeSize ?? '');
    setEditNotes(p.giftPreferences?.notes ?? '');
  };

  const submitEditParticipant = (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    void action.run(async () => {
      const { error } = await api.PATCH('/api/v1/secret-santa/groups/{id}/participants/{pid}', {
        params: { path: { id: group.id, pid: editTarget.id } },
        body: {
          displayName: editName.trim(),
          nickname: editNickname.trim() || null,
          contactEmail: editEmail.trim() || null,
          giftPreferences: {
            shoeSize: editShoeSize.trim() || null,
            notes: editNotes.trim() || null,
          },
        },
      });
      if (error) throw error;
      setEditTarget(null);
      groupQuery.reload();
    });
  };

  const runDraw = (force: boolean) => {
    setNotice(null);
    void action.run(async () => {
      const { data, error } = await api.POST('/api/v1/secret-santa/groups/{id}/draw', {
        params: { path: { id: group.id } },
        body: { force },
      });
      if (error) {
        const apiErr = toApiError(error);
        if (apiErr.code === 'secretSanta.missingGiftInfo' && !force) {
          setForceDrawMessage(apiErr.message);
          return;
        }
        throw error;
      }
      if (data) {
        groupQuery.setData(data);
        setForceDrawMessage(null);
        setNotice(m.secretSanta.manage.drawSuccess);
      }
    });
  };

  const runRedraw = () => {
    setNotice(null);
    void action.run(async () => {
      const { data, error } = await api.POST('/api/v1/secret-santa/groups/{id}/redraw', {
        params: { path: { id: group.id } },
        body: { force: true },
      });
      if (error || !data) throw error;
      groupQuery.setData(data);
      setConfirmRedraw(false);
      setNotice(m.secretSanta.manage.drawSuccess);
    });
  };

  const changeGroupStatus = (status: 'open' | 'finished') => {
    void action.run(async () => {
      const { data, error } = await api.PATCH('/api/v1/secret-santa/groups/{id}', {
        params: { path: { id: group.id } },
        body: { status },
      });
      if (error || !data) throw error;
      groupQuery.setData(data);
    });
  };

  const handleDeleteGroup = () => {
    void action.run(async () => {
      const { error } = await api.DELETE('/api/v1/secret-santa/groups/{id}', {
        params: { path: { id: group.id } },
      });
      if (error) throw error;
      navigate('/groups');
    });
  };

  const participantOptions = [
    { value: '', label: '—' },
    ...group.participants.map((p) => ({ value: p.id, label: p.displayName })),
  ];

  return (
    <>
      <PageHeader
        title={group.name}
        subtitle={
          <span className="ss-badges" style={{ marginTop: 4 }}>
            <ThemeBadge theme={group.theme} />
            <StatusBadge status={group.status} />
            {group.isOwner && <Badge>{m.secretSanta.organizer}</Badge>}
          </span>
        }
        actions={
          <Link className="button ghost" to="/groups">
            <Icon name="back" /> {m.secretSanta.title}
          </Link>
        }
      />

      <GroupMetaLine
        eventDate={group.eventDate}
        eventLocation={group.eventLocation}
        budgetMinCents={group.budgetMinCents}
        budgetMaxCents={group.budgetMaxCents}
      />
      {group.description && <p style={{ marginTop: 4 }}>{group.description}</p>}

      <div className="ss-kpi-grid" style={{ marginTop: 14 }}>
        <div className="ss-kpi is-yellow">
          <div className="ss-kpi-label">{m.secretSanta.tabs.manage}</div>
          <div className="ss-kpi-value">{group.participants.length}</div>
        </div>
        <div className="ss-kpi is-pink">
          <div className="ss-kpi-label">{m.secretSanta.manage.giftReady}</div>
          <div className="ss-kpi-value">
            {group.participants.filter((p) => p.giftInfoCompleted).length}/
            {group.participants.length}
          </div>
        </div>
        <div className="ss-kpi is-cyan">
          <div className="ss-kpi-label">
            {group.status === 'open'
              ? m.secretSanta.claimStatuses.claimed
              : m.secretSanta.manage.revealedBadge}
          </div>
          <div className="ss-kpi-value">
            {group.status === 'open'
              ? `${group.participants.filter((p) => p.claimStatus === 'claimed').length}/${group.participants.length}`
              : `${group.participants.filter((p) => p.revealed).length}/${group.participants.length}`}
          </div>
        </div>
      </div>

      {notice && <SuccessAlert>{notice}</SuccessAlert>}
      <ErrorAlert error={action.error} />

      <nav className="ss-tabs" aria-label={group.name}>
        {group.myParticipant && (
          <button
            type="button"
            className={activeTab === 'mySlip' ? 'ss-tab active' : 'ss-tab'}
            onClick={() => setTab('mySlip')}
          >
            {m.secretSanta.tabs.mySlip}
          </button>
        )}
        {group.myParticipant && group.status !== 'open' && (
          <button
            type="button"
            className={activeTab === 'questions' ? 'ss-tab active' : 'ss-tab'}
            onClick={() => setTab('questions')}
          >
            {m.secretSanta.tabs.questions}
          </button>
        )}
        <button
          type="button"
          className={activeTab === 'manage' ? 'ss-tab active' : 'ss-tab'}
          onClick={() => setTab('manage')}
        >
          {m.secretSanta.tabs.manage}
          {pendingClaims.length > 0 && group.isOwner ? ` (${pendingClaims.length})` : ''}
        </button>
      </nav>

      {activeTab === 'mySlip' && group.myParticipant && (
        <>
          <RevealCard
            status={group.status}
            participant={group.myParticipant}
            onReveal={async () => {
              const { data, error } = await api.POST('/api/v1/secret-santa/groups/{id}/reveal', {
                params: { path: { id: group.id } },
              });
              if (error || !data) throw error;
              updateMyParticipant(data);
              groupQuery.reload();
            }}
            onToggleBought={async (giftBought) => {
              const { data, error } = await api.PATCH(
                '/api/v1/secret-santa/groups/{id}/my-gift-status',
                { params: { path: { id: group.id } }, body: { giftBought } },
              );
              if (error || !data) throw error;
              updateMyParticipant(data);
            }}
          />

          <GiftPreferencesForm
            theme={group.theme}
            giftFields={group.giftFields}
            participant={group.myParticipant}
            onSave={async (payload) => {
              const { data, error } = await api.PATCH(
                '/api/v1/secret-santa/groups/{id}/my-preferences',
                { params: { path: { id: group.id } }, body: payload },
              );
              if (error || !data) throw error;
              updateMyParticipant(data);
              groupQuery.reload();
            }}
          />
        </>
      )}

      {activeTab === 'questions' && group.myParticipant && group.status !== 'open' && (
        <AnonymousQuestionsPanel
          revealed={group.myParticipant.revealed}
          questions={questionsQuery.data ?? { sent: [], received: [] }}
          onAsk={async (question) => {
            const { error } = await api.POST('/api/v1/secret-santa/groups/{id}/questions', {
              params: { path: { id: group.id } },
              body: { question },
            });
            if (error) throw error;
            questionsQuery.reload();
          }}
          onAnswer={async (qid, answer) => {
            const { error } = await api.POST(
              '/api/v1/secret-santa/groups/{id}/questions/{qid}/answer',
              { params: { path: { id: group.id, qid } }, body: { answer } },
            );
            if (error) throw error;
            questionsQuery.reload();
          }}
        />
      )}

      {activeTab === 'manage' && (
        <div style={{ display: 'grid', gap: 20 }}>
          {group.isOwner && (
            <section className="card">
              <div className="card-head">
                <div>
                  <h2>{m.secretSanta.manage.inviteTitle}</h2>
                  <p className="muted">{m.secretSanta.manage.inviteHelp}</p>
                </div>
              </div>
              <div className="ss-inline-form">
                <input
                  readOnly
                  value={group.inviteUrl}
                  aria-label={m.secretSanta.manage.inviteTitle}
                />
                <button
                  type="button"
                  onClick={() =>
                    void copyToClipboard(group.inviteUrl).then((ok) => ok && setCopiedInvite(true))
                  }
                >
                  <Icon name="copy" />{' '}
                  {copiedInvite ? m.security.copied : m.secretSanta.manage.copyInvite}
                </button>
                <a
                  className="button ghost"
                  href={whatsappShareUrl(
                    f(m.secretSanta.manage.whatsappGroupMessage, {
                      name: group.name,
                      url: group.inviteUrl,
                    }),
                  )}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Icon name="share" /> {m.secretSanta.manage.shareWhatsapp}
                </a>
              </div>
            </section>
          )}

          {group.isOwner && pendingClaims.length > 0 && (
            <section className="ss-banner">
              <h3>{m.secretSanta.manage.pendingClaimsTitle}</h3>
              <ul className="rows">
                {pendingClaims.map((p) => (
                  <li key={p.id}>
                    <div className="row-main">
                      <span className="row-title">{p.displayName}</span>
                      <span className="row-meta">
                        {[p.pendingClaimNote, p.pendingClaimEmail].filter(Boolean).join(' · ') ||
                          '—'}
                      </span>
                    </div>
                    <div className="row-actions">
                      <button
                        type="button"
                        disabled={action.busy}
                        onClick={() =>
                          void action.run(async () => {
                            const { error } = await api.POST(
                              '/api/v1/secret-santa/groups/{id}/participants/{pid}/approve-claim',
                              { params: { path: { id: group.id, pid: p.id } } },
                            );
                            if (error) throw error;
                            setNotice(m.secretSanta.manage.claimApproved);
                            groupQuery.reload();
                          })
                        }
                      >
                        {m.secretSanta.manage.approve}
                      </button>
                      <button
                        type="button"
                        className="ghost"
                        disabled={action.busy}
                        onClick={() =>
                          void action.run(async () => {
                            const { error } = await api.POST(
                              '/api/v1/secret-santa/groups/{id}/participants/{pid}/reject-claim',
                              { params: { path: { id: group.id, pid: p.id } } },
                            );
                            if (error) throw error;
                            setNotice(m.secretSanta.manage.claimRejected);
                            groupQuery.reload();
                          })
                        }
                      >
                        {m.secretSanta.manage.reject}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {group.isOwner && group.status !== 'finished' && (
            <section className="card">
              <div className="card-head">
                <h2>{m.secretSanta.manage.addTitle}</h2>
                <div className="ss-badges">
                  <button
                    type="button"
                    className={addMode === 'single' ? '' : 'ghost'}
                    onClick={() => setAddMode('single')}
                  >
                    {m.secretSanta.manage.addSingleTab}
                  </button>
                  <button
                    type="button"
                    className={addMode === 'batch' ? '' : 'ghost'}
                    onClick={() => setAddMode('batch')}
                  >
                    {m.secretSanta.manage.addBatchTab}
                  </button>
                </div>
              </div>

              {addMode === 'single' ? (
                <form onSubmit={handleAddSingle} noValidate>
                  <div className="ss-form-row">
                    <Field
                      label={m.secretSanta.fields.displayName}
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      required
                    />
                    <Field
                      label={m.secretSanta.fields.nickname}
                      value={newNickname}
                      onChange={(e) => setNewNickname(e.target.value)}
                    />
                    <Field
                      label={m.secretSanta.manage.contactEmailOptional}
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                    />
                  </div>
                  <div className="panel-actions start">
                    <button type="submit" disabled={action.busy || !newName.trim()}>
                      <Icon name="plus" /> {m.secretSanta.manage.addButton}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleAddBatch} noValidate>
                  <div className="field">
                    <label htmlFor="ss-batch">{m.secretSanta.manage.batchLabel}</label>
                    <textarea
                      id="ss-batch"
                      className="ss-textarea"
                      value={batchNames}
                      onChange={(e) => setBatchNames(e.target.value)}
                      placeholder={m.secretSanta.manage.batchPlaceholder}
                    />
                    <small className="hint">{m.secretSanta.manage.batchHint}</small>
                  </div>
                  <div className="panel-actions start">
                    <button type="submit" disabled={action.busy || !batchNames.trim()}>
                      <Icon name="plus" /> {m.secretSanta.manage.addBatchButton}
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          <section className="card">
            <div className="card-head">
              <h2>
                {f(m.secretSanta.participantsCount, { n: String(group.participants.length) })}
              </h2>
              <div className="ss-stats">
                <span>
                  {f(m.secretSanta.giftReadyCount, {
                    done: String(group.participants.filter((p) => p.giftInfoCompleted).length),
                    total: String(group.participants.length),
                  })}
                </span>
                {group.status !== 'open' && (
                  <>
                    <span>
                      {f(m.secretSanta.revealedCount, {
                        done: String(group.participants.filter((p) => p.revealed).length),
                        total: String(group.participants.length),
                      })}
                    </span>
                    <span>
                      {f(m.secretSanta.boughtCount, {
                        done: String(group.giftBoughtCount),
                        total: String(group.participants.length),
                      })}
                    </span>
                  </>
                )}
              </div>
            </div>

            <ul className="rows">
              {group.participants.map((p) => (
                <li key={p.id}>
                  <div className="row-main">
                    <span className="row-title">
                      {p.displayName}
                      {p.nickname ? ` (${p.nickname})` : ''}
                      {p.isMe && <Badge tone="accent">{m.secretSanta.participant}</Badge>}
                    </span>
                    <div className="ss-badges" style={{ marginTop: 4 }}>
                      <Badge
                        tone={
                          p.claimStatus === 'claimed'
                            ? 'success'
                            : p.claimStatus === 'pending'
                              ? 'warning'
                              : 'neutral'
                        }
                      >
                        {m.secretSanta.claimStatuses[p.claimStatus]}
                      </Badge>
                      <Badge>
                        {p.hasAccount
                          ? m.secretSanta.manage.hasAccount
                          : m.secretSanta.manage.guestMode}
                      </Badge>
                      {p.hasPin && <Badge>{m.secretSanta.manage.pinActive}</Badge>}
                      <Badge tone={p.giftInfoCompleted ? 'success' : 'warning'}>
                        {p.giftInfoCompleted
                          ? m.secretSanta.manage.giftReady
                          : m.secretSanta.manage.giftMissing}
                      </Badge>
                      {group.status !== 'open' && (
                        <Badge tone={p.revealed ? 'success' : 'neutral'}>
                          {p.revealed
                            ? m.secretSanta.manage.revealedBadge
                            : m.secretSanta.manage.notRevealedBadge}
                        </Badge>
                      )}
                      {group.isOwner && p.giftPreferences?.shoeSize && (
                        <Badge tone="accent">{p.giftPreferences.shoeSize}</Badge>
                      )}
                    </div>
                  </div>
                  {group.isOwner && (
                    <div className="row-actions">
                      {!p.hasAccount && (
                        <button type="button" className="ghost" onClick={() => openPersonalLink(p)}>
                          <Icon name="share" /> {m.secretSanta.manage.personalLink}
                        </button>
                      )}
                      <button
                        type="button"
                        className="ghost"
                        onClick={() => openEditParticipant(p)}
                      >
                        {m.secretSanta.manage.editParticipant}
                      </button>
                      {group.status === 'open' && (
                        <button
                          type="button"
                          className="ghost"
                          onClick={() =>
                            void action.run(async () => {
                              const { error } = await api.DELETE(
                                '/api/v1/secret-santa/groups/{id}/participants/{pid}',
                                { params: { path: { id: group.id, pid: p.id } } },
                              );
                              if (error) throw error;
                              groupQuery.reload();
                            })
                          }
                        >
                          <Icon name="trash" /> {m.secretSanta.manage.removeParticipant}
                        </button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>

          {group.isOwner && (
            <section className="card">
              <div className="card-head">
                <div>
                  <h2>{m.secretSanta.manage.exclusionsTitle}</h2>
                  <p className="muted">{m.secretSanta.manage.exclusionsHelp}</p>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!exA || !exB || exA === exB) return;
                  void action.run(async () => {
                    const { error } = await api.POST(
                      '/api/v1/secret-santa/groups/{id}/exclusions',
                      {
                        params: { path: { id: group.id } },
                        body: {
                          participantId: exA,
                          excludedParticipantId: exB,
                          bidirectional: exBidi,
                        },
                      },
                    );
                    if (error) throw error;
                    setExA('');
                    setExB('');
                    groupQuery.reload();
                  });
                }}
                noValidate
                style={{ marginBottom: 14 }}
              >
                <div className="ss-form-row">
                  <SelectField
                    label={m.secretSanta.manage.personA}
                    value={exA}
                    onChange={(e) => setExA(e.target.value)}
                    options={participantOptions}
                  />
                  <SelectField
                    label={m.secretSanta.manage.personB}
                    value={exB}
                    onChange={(e) => setExB(e.target.value)}
                    options={participantOptions}
                  />
                </div>
                <div style={{ margin: '10px 0 12px' }}>
                  <Checkbox
                    label={m.secretSanta.manage.bidirectional}
                    checked={exBidi}
                    onChange={(e) => setExBidi(e.target.checked)}
                  />
                </div>
                <button type="submit" disabled={action.busy || !exA || !exB || exA === exB}>
                  {m.secretSanta.manage.addExclusion}
                </button>
              </form>

              {group.exclusions.length === 0 ? (
                <p className="muted">{m.secretSanta.manage.noExclusions}</p>
              ) : (
                <ul className="rows">
                  {group.exclusions.map((ex) => (
                    <li key={ex.id}>
                      <span className="row-title">
                        {ex.participantName} ↛ {ex.excludedParticipantName}
                      </span>
                      <button
                        type="button"
                        className="ghost"
                        onClick={() =>
                          void action.run(async () => {
                            const { error } = await api.DELETE(
                              '/api/v1/secret-santa/groups/{id}/exclusions/{eid}',
                              { params: { path: { id: group.id, eid: ex.id } } },
                            );
                            if (error) throw error;
                            groupQuery.reload();
                          })
                        }
                      >
                        <Icon name="trash" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {group.isOwner && (
            <section className="card">
              <div className="card-head">
                <div>
                  <h2>{m.secretSanta.manage.drawSectionTitle}</h2>
                  <p className="muted">{m.secretSanta.manage.drawSectionHelp}</p>
                </div>
              </div>
              <div className="panel-actions start" style={{ flexWrap: 'wrap' }}>
                {group.status === 'open' && (
                  <button
                    type="button"
                    className="primary"
                    disabled={action.busy}
                    onClick={() => runDraw(false)}
                  >
                    <Icon name="gift" /> {m.secretSanta.manage.drawButton}
                  </button>
                )}
                {group.status === 'drawn' && (
                  <>
                    <button
                      type="button"
                      className="ghost"
                      disabled={action.busy}
                      onClick={() => setConfirmRedraw(true)}
                    >
                      {m.secretSanta.manage.redrawButton}
                    </button>
                    <button
                      type="button"
                      disabled={action.busy}
                      onClick={() => changeGroupStatus('finished')}
                    >
                      {m.secretSanta.manage.finishButton}
                    </button>
                  </>
                )}
                {group.status === 'finished' && (
                  <button
                    type="button"
                    className="ghost"
                    disabled={action.busy}
                    onClick={() => changeGroupStatus('open')}
                  >
                    {m.secretSanta.manage.reopenButton}
                  </button>
                )}
                <button
                  type="button"
                  className="danger"
                  disabled={action.busy}
                  onClick={() => setConfirmDelete(true)}
                >
                  {m.secretSanta.manage.deleteGroup}
                </button>
              </div>
            </section>
          )}
        </div>
      )}

      {linkModal && (
        <Modal
          title={f(m.secretSanta.manage.personalLinkTitle, { name: linkModal.displayName })}
          onClose={() => setLinkModal(null)}
        >
          {linkModal.hasAccount ? (
            <p className="muted">{m.secretSanta.manage.personalLinkAccountNote}</p>
          ) : linkModal.url ? (
            <>
              <p className="muted">
                {f(m.secretSanta.manage.personalLinkHelp, { name: linkModal.displayName })}
              </p>
              <div className="field">
                <input
                  readOnly
                  value={linkModal.url}
                  aria-label={m.secretSanta.manage.personalLink}
                />
              </div>
              <div className="panel-actions start" style={{ flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() =>
                    void copyToClipboard(linkModal.url!).then((ok) => ok && setCopiedPersonal(true))
                  }
                >
                  <Icon name="copy" /> {copiedPersonal ? m.security.copied : m.security.copy}
                </button>
                <a
                  className="button ghost"
                  href={whatsappShareUrl(
                    f(m.secretSanta.manage.whatsappPersonalMessage, {
                      person: linkModal.displayName,
                      name: group.name,
                      url: linkModal.url,
                    }),
                  )}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Icon name="share" /> {m.secretSanta.manage.shareWhatsapp}
                </a>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => rotatePersonalLink(linkModal.participantId)}
                >
                  {m.secretSanta.manage.rotateLink}
                </button>
              </div>
              <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>
                {m.secretSanta.manage.rotateConfirm}
              </p>
            </>
          ) : (
            <>
              <p className="muted">{m.secretSanta.manage.personalLinkNoCopy}</p>
              <div className="panel-actions start">
                <button type="button" onClick={() => rotatePersonalLink(linkModal.participantId)}>
                  {m.secretSanta.manage.rotateLink}
                </button>
              </div>
            </>
          )}
          <div className="panel-actions">
            <button type="button" className="ghost" onClick={() => setLinkModal(null)}>
              {m.common.close}
            </button>
          </div>
        </Modal>
      )}

      {editTarget && (
        <Modal
          title={`${m.secretSanta.manage.editParticipant}: ${editTarget.displayName}`}
          onClose={() => setEditTarget(null)}
        >
          <form onSubmit={submitEditParticipant} noValidate>
            <Field
              label={m.secretSanta.fields.displayName}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
            />
            <Field
              label={m.secretSanta.fields.nickname}
              value={editNickname}
              onChange={(e) => setEditNickname(e.target.value)}
            />
            <Field
              label={m.common.email}
              type="email"
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
            />
            <div className="field">
              <label>{m.secretSanta.fields.shoeSize}</label>
              <div className="ss-chips">
                {SHOE_SIZES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={editShoeSize === s ? 'ss-chip active' : 'ss-chip'}
                    onClick={() => setEditShoeSize(editShoeSize === s ? '' : s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
              <input
                value={editShoeSize}
                onChange={(e) => setEditShoeSize(e.target.value)}
                placeholder={m.secretSanta.fields.shoeSizePlaceholder}
              />
            </div>
            <Field
              label={m.secretSanta.fields.notes}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
            />
            <FormError error={action.error as ApiError | null} />
            <div className="panel-actions">
              <button type="button" className="ghost" onClick={() => setEditTarget(null)}>
                {m.common.cancel}
              </button>
              <button type="submit" disabled={action.busy || !editName.trim()}>
                {m.common.save}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {forceDrawMessage && (
        <ConfirmDialog
          title={m.secretSanta.manage.forceDrawTitle}
          text={forceDrawMessage}
          confirmLabel={m.secretSanta.manage.forceDrawConfirm}
          busy={action.busy}
          error={action.error}
          onConfirm={() => runDraw(true)}
          onClose={() => setForceDrawMessage(null)}
        />
      )}

      {confirmRedraw && (
        <ConfirmDialog
          title={m.secretSanta.manage.redrawConfirmTitle}
          text={m.secretSanta.manage.redrawConfirmText}
          confirmLabel={m.secretSanta.manage.redrawButton}
          busy={action.busy}
          error={action.error}
          onConfirm={runRedraw}
          onClose={() => setConfirmRedraw(false)}
        />
      )}

      {confirmDelete && (
        <ConfirmDialog
          title={f(m.secretSanta.manage.deleteGroupConfirm, { name: group.name })}
          text={m.secretSanta.manage.deleteGroupText}
          confirmLabel={m.secretSanta.manage.deleteGroup}
          busy={action.busy}
          error={action.error}
          onConfirm={handleDeleteGroup}
          onClose={() => setConfirmDelete(false)}
        />
      )}
    </>
  );
}
