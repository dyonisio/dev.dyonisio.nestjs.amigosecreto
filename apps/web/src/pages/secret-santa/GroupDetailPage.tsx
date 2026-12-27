import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, toApiError, type ApiError } from '../../api/client';
import type { components } from '../../api/schema';
import { useAuth } from '../../auth/AuthProvider';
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
  HavaianasStylePicker,
  RevealCard,
  ShoeSizePicker,
  StatusBadge,
  ThemeBadge,
  WhatsappOptInCard,
  whatsappShareUrl,
  type GiftPreferences,
} from './SecretSantaShared';

type GroupDetail = components['schemas']['GroupDetailDto'];
type ParticipantSummary = components['schemas']['ParticipantSummaryDto'];
type ParticipantLink = components['schemas']['ParticipantInviteLinkDto'];

export function GroupDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { m, f } = useI18n();
  const isAdmin = user?.role === 'admin';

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
  const [newPhone, setNewPhone] = useState('');
  const [batchNames, setBatchNames] = useState('');
  const [waBroadcastMsg, setWaBroadcastMsg] = useState('');
  const [resentDrawIds, setResentDrawIds] = useState<string[]>([]);
  const [resendingDrawId, setResendingDrawId] = useState<string | null>(null);
  const [confirmResendPending, setConfirmResendPending] = useState(false);

  // Grupos familiares
  const [editingFamilyId, setEditingFamilyId] = useState<string | null>(null);
  const [familyName, setFamilyName] = useState('');
  const [familyMembers, setFamilyMembers] = useState<string[]>([]);

  // Restrições individuais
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
  const [editPhone, setEditPhone] = useState('');
  const [editPrefs, setEditPrefs] = useState<Partial<GiftPreferences>>({});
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
              whatsappPhone: newPhone.trim() || null,
            },
          ],
        },
      });
      if (error) throw error;
      setNewName('');
      setNewNickname('');
      setNewEmail('');
      setNewPhone('');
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
    setEditPhone(p.whatsappPhone ?? '');
    setEditPrefs(p.giftPreferences ? { ...p.giftPreferences } : {});
  };

  const setEditPref = (key: keyof GiftPreferences, value: string) => {
    setEditPrefs((prev) => ({ ...prev, [key]: value.trim() ? value : null }));
  };

  const submitEditParticipant = (e: FormEvent, forceWhatsapp = false) => {
    e.preventDefault();
    if (!editTarget) return;
    const clean = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);
    void action.run(async () => {
      const phone = editPhone.trim() || null;
      const { error } = await api.PATCH('/api/v1/secret-santa/groups/{id}/participants/{pid}', {
        params: { path: { id: group.id, pid: editTarget.id } },
        body: {
          displayName: editName.trim(),
          nickname: editNickname.trim() || null,
          contactEmail: editEmail.trim() || null,
          whatsappPhone: phone,
          giftPreferences: {
            shoeSize: clean(editPrefs.shoeSize),
            style: clean(editPrefs.style),
            favoriteColors: clean(editPrefs.favoriteColors),
            avoidColors: clean(editPrefs.avoidColors),
            clothingSize: clean(editPrefs.clothingSize),
            wishlist: clean(editPrefs.wishlist),
            links: clean(editPrefs.links),
            notes: clean(editPrefs.notes),
          },
        },
      });
      if (error) throw error;
      if (forceWhatsapp && phone) {
        const { error: forceErr } = await api.POST(
          '/api/v1/secret-santa/groups/{id}/participants/{pid}/whatsapp/force-activate',
          {
            params: { path: { id: group.id, pid: editTarget.id } },
            body: { whatsappPhone: phone },
          },
        );
        if (forceErr) throw forceErr;
        setNotice(f(m.secretSanta.manage.forceWhatsappSuccess, { name: editName.trim() }));
      }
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

  const handleDuplicateGroup = () => {
    setNotice(null);
    void action.run(async () => {
      const { data, error } = await api.POST('/api/v1/secret-santa/groups/{id}/duplicate', {
        params: { path: { id: group.id } },
      });
      if (error || !data) throw error;
      setNotice(m.secretSanta.manage.duplicateSuccess);
      navigate(`/groups/${data.id}`);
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

  const familyGroups = group.familyGroups ?? [];
  const familiesByParticipant = new Map<string, string[]>();
  for (const fam of familyGroups) {
    for (const pid of fam.participantIds) {
      const list = familiesByParticipant.get(pid) ?? [];
      list.push(fam.name);
      familiesByParticipant.set(pid, list);
    }
  }

  const toggleFamilyMember = (pid: string) => {
    setFamilyMembers((prev) =>
      prev.includes(pid) ? prev.filter((item) => item !== pid) : [...prev, pid],
    );
  };

  const resetFamilyForm = () => {
    setEditingFamilyId(null);
    setFamilyName('');
    setFamilyMembers([]);
  };

  const handleSaveFamily = (e: FormEvent) => {
    e.preventDefault();
    if (!familyName.trim() || familyMembers.length < 2) return;
    setNotice(null);
    void action.run(async () => {
      if (editingFamilyId) {
        const { error } = await api.PATCH('/api/v1/secret-santa/groups/{id}/families/{fid}', {
          params: { path: { id: group.id, fid: editingFamilyId } },
          body: { name: familyName.trim(), participantIds: familyMembers },
        });
        if (error) throw error;
      } else {
        const { error } = await api.POST('/api/v1/secret-santa/groups/{id}/families', {
          params: { path: { id: group.id } },
          body: { name: familyName.trim(), participantIds: familyMembers },
        });
        if (error) throw error;
      }
      resetFamilyForm();
      setNotice(m.secretSanta.manage.familySaved);
      groupQuery.reload();
    });
  };

  const unansweredQuestions = questionsQuery.data?.received.filter((q) => !q.answer).length ?? 0;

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
          <>
            {group.isOwner && (
              <button
                type="button"
                className="ghost"
                disabled={action.busy}
                onClick={handleDuplicateGroup}
              >
                <Icon name="copy" /> {m.secretSanta.manage.duplicateGroup}
              </button>
            )}
            <Link className="button ghost" to="/groups">
              <Icon name="back" /> {m.secretSanta.title}
            </Link>
          </>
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
            {unansweredQuestions > 0 && (
              <span className="ss-tab-badge">
                {f(m.secretSanta.questions.newCount, { n: String(unansweredQuestions) })}
              </span>
            )}
          </button>
        )}
        <button
          type="button"
          className={activeTab === 'manage' ? 'ss-tab active' : 'ss-tab'}
          onClick={() => setTab('manage')}
        >
          {m.secretSanta.tabs.manage}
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

          <WhatsappOptInCard
            botEnabled={group.whatsappBotEnabled}
            participant={group.myParticipant}
            onRequestOptIn={async (whatsappPhone) => {
              const { data, error } = await api.POST(
                '/api/v1/secret-santa/groups/{id}/whatsapp/opt-in',
                {
                  params: { path: { id: group.id } },
                  body: { whatsappPhone: whatsappPhone ?? null },
                },
              );
              if (error || !data) throw error;
              return data;
            }}
            onRefresh={() => groupQuery.reload()}
          />
        </>
      )}

      {activeTab === 'questions' && group.myParticipant && group.status !== 'open' && (
        <AnonymousQuestionsPanel
          revealed={group.myParticipant.revealed}
          assignedTargetName={group.myParticipant.assignedTo?.displayName ?? null}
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

          {group.drawAudit && (
            <section
              className={
                group.drawAudit.valid ? 'card ss-audit-card is-ok' : 'card ss-audit-card is-bad'
              }
            >
              <div className="card-head">
                <div>
                  <h2>{m.secretSanta.manage.auditTitle}</h2>
                </div>
                <Badge tone={group.drawAudit.valid ? 'success' : 'danger'}>
                  {group.drawAudit.valid
                    ? m.secretSanta.manage.auditValidBadge
                    : m.secretSanta.manage.auditInvalidBadge}
                </Badge>
              </div>
              <ul className="ss-audit-list">
                <li>
                  <span
                    className={
                      group.drawAudit.unassignedCount === 0 ? 'ss-audit-dot ok' : 'ss-audit-dot bad'
                    }
                    aria-hidden="true"
                  >
                    {group.drawAudit.unassignedCount === 0 ? '✓' : '!'}
                  </span>
                  {f(m.secretSanta.manage.auditAssigned, {
                    done: String(group.drawAudit.assignedCount),
                    total: String(group.drawAudit.totalParticipants),
                  })}
                </li>
                <li>
                  <span
                    className={
                      group.drawAudit.duplicateReceiversCount === 0 &&
                      group.drawAudit.uniqueReceiversCount === group.drawAudit.totalParticipants
                        ? 'ss-audit-dot ok'
                        : 'ss-audit-dot bad'
                    }
                    aria-hidden="true"
                  >
                    {group.drawAudit.duplicateReceiversCount === 0 &&
                    group.drawAudit.uniqueReceiversCount === group.drawAudit.totalParticipants
                      ? '✓'
                      : '!'}
                  </span>
                  {f(m.secretSanta.manage.auditUnique, {
                    done: String(group.drawAudit.uniqueReceiversCount),
                    total: String(group.drawAudit.totalParticipants),
                    dup: String(group.drawAudit.duplicateReceiversCount),
                  })}
                </li>
                <li>
                  <span
                    className={
                      group.drawAudit.selfDrawsCount === 0 ? 'ss-audit-dot ok' : 'ss-audit-dot bad'
                    }
                    aria-hidden="true"
                  >
                    {group.drawAudit.selfDrawsCount === 0 ? '✓' : '!'}
                  </span>
                  {f(m.secretSanta.manage.auditNoSelf, {
                    n: String(group.drawAudit.selfDrawsCount),
                  })}
                </li>
                <li>
                  <span
                    className={
                      group.drawAudit.ruleViolationsCount === 0
                        ? 'ss-audit-dot ok'
                        : 'ss-audit-dot bad'
                    }
                    aria-hidden="true"
                  >
                    {group.drawAudit.ruleViolationsCount === 0 ? '✓' : '!'}
                  </span>
                  {f(m.secretSanta.manage.auditRules, {
                    n: String(group.drawAudit.ruleViolationsCount),
                  })}
                </li>
              </ul>
            </section>
          )}

          {group.isOwner && group.status === 'open' && (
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
                    <Field
                      label={m.secretSanta.fields.whatsappPhone}
                      type="tel"
                      placeholder={m.secretSanta.fields.whatsappPhonePlaceholder}
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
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
                {(group.whatsappBotEnabled ||
                  group.participants.some((p) => p.whatsappOptedIn)) && (
                  <span>
                    {f(m.secretSanta.manage.whatsappOptedInCount, {
                      done: String(group.participants.filter((p) => p.whatsappOptedIn).length),
                      total: String(group.participants.length),
                    })}
                  </span>
                )}
                {group.isOwner &&
                  group.status !== 'open' &&
                  group.participants.some((p) => p.whatsappOptedIn) && (
                    <span>
                      {f(m.secretSanta.manage.drawWhatsappSentCount, {
                        done: String(
                          group.participants.filter((p) => p.whatsappOptedIn && p.drawWhatsappSent)
                            .length,
                        ),
                        total: String(group.participants.filter((p) => p.whatsappOptedIn).length),
                      })}
                    </span>
                  )}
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

            {group.isOwner &&
              group.status !== 'open' &&
              group.whatsappBotEnabled &&
              group.participants.some((p) => p.whatsappOptedIn && !p.drawWhatsappSent) && (
                <div className="panel-actions start" style={{ marginBottom: 14 }}>
                  <button
                    type="button"
                    className="primary"
                    disabled={action.busy}
                    onClick={() => setConfirmResendPending(true)}
                  >
                    <Icon name="share" />{' '}
                    {f(m.secretSanta.manage.resendPendingDrawButton, {
                      n: String(
                        group.participants.filter((p) => p.whatsappOptedIn && !p.drawWhatsappSent)
                          .length,
                      ),
                    })}
                  </button>
                </div>
              )}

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
                      {p.whatsappOptedIn ? (
                        <Badge tone="success">✓ {m.secretSanta.manage.whatsappActiveBadge}</Badge>
                      ) : (
                        group.isOwner &&
                        p.whatsappPhone && (
                          <Badge tone="warning">{m.secretSanta.manage.whatsappPendingBadge}</Badge>
                        )
                      )}
                      {group.isOwner && group.status !== 'open' && p.whatsappOptedIn && (
                        <Badge tone={p.drawWhatsappSent ? 'success' : 'warning'}>
                          {p.drawWhatsappSent
                            ? `✓ ${m.secretSanta.manage.drawWhatsappSentBadge}`
                            : m.secretSanta.manage.drawWhatsappPendingBadge}
                        </Badge>
                      )}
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
                      {group.isOwner &&
                        (familiesByParticipant.get(p.id) ?? []).map((fname) => (
                          <Badge key={fname} tone="neutral">
                            {fname}
                          </Badge>
                        ))}
                    </div>
                  </div>
                  {(group.isOwner || isAdmin) && (
                    <div className="row-actions">
                      {group.isOwner && !p.hasAccount && (
                        <button type="button" className="ghost" onClick={() => openPersonalLink(p)}>
                          <Icon name="share" /> {m.secretSanta.manage.personalLink}
                        </button>
                      )}
                      {group.isOwner && group.status !== 'open' && p.whatsappOptedIn && (
                        <button
                          type="button"
                          className="ghost"
                          disabled={action.busy}
                          onClick={() => {
                            setNotice(null);
                            setResendingDrawId(p.id);
                            void action
                              .run(async () => {
                                const { data, error } = await api.POST(
                                  '/api/v1/secret-santa/groups/{id}/participants/{pid}/whatsapp/resend-draw',
                                  { params: { path: { id: group.id, pid: p.id } } },
                                );
                                if (error || !data) throw error;
                                if (data.sent) {
                                  setResentDrawIds((prev) =>
                                    prev.includes(p.id) ? prev : [...prev, p.id],
                                  );
                                  setNotice(
                                    f(m.secretSanta.manage.resendDrawWhatsappSuccess, {
                                      name: p.displayName,
                                    }),
                                  );
                                  groupQuery.reload();
                                } else {
                                  setNotice(
                                    f(m.secretSanta.manage.resendDrawWhatsappFailed, {
                                      name: p.displayName,
                                      chatId: data.chatId,
                                    }),
                                  );
                                }
                              })
                              .finally(() => setResendingDrawId(null));
                          }}
                        >
                          <Icon name={resentDrawIds.includes(p.id) ? 'check' : 'share'} />{' '}
                          {resendingDrawId === p.id
                            ? m.common.loading
                            : resentDrawIds.includes(p.id)
                              ? m.secretSanta.manage.resendDrawWhatsappSentBadge
                              : m.secretSanta.manage.resendDrawWhatsappButton}
                        </button>
                      )}
                      {isAdmin && !p.whatsappOptedIn && (
                        <button
                          type="button"
                          className="ghost"
                          disabled={action.busy}
                          onClick={() => {
                            if (!p.whatsappPhone) {
                              openEditParticipant(p);
                              return;
                            }
                            void action.run(async () => {
                              const { error } = await api.POST(
                                '/api/v1/secret-santa/groups/{id}/participants/{pid}/whatsapp/force-activate',
                                {
                                  params: { path: { id: group.id, pid: p.id } },
                                  body: { whatsappPhone: p.whatsappPhone },
                                },
                              );
                              if (error) throw error;
                              setNotice(
                                f(m.secretSanta.manage.forceWhatsappSuccess, {
                                  name: p.displayName,
                                }),
                              );
                              groupQuery.reload();
                            });
                          }}
                        >
                          <Icon name="check" /> {m.secretSanta.manage.forceWhatsappButton}
                        </button>
                      )}
                      {group.isOwner && p.claimStatus === 'claimed' && !p.isMe && (
                        <button
                          type="button"
                          className="ghost"
                          disabled={action.busy}
                          onClick={() =>
                            void action.run(async () => {
                              const { error } = await api.POST(
                                '/api/v1/secret-santa/groups/{id}/participants/{pid}/release-claim',
                                { params: { path: { id: group.id, pid: p.id } } },
                              );
                              if (error) throw error;
                              setNotice(m.secretSanta.manage.claimReleased);
                              groupQuery.reload();
                            })
                          }
                        >
                          {m.secretSanta.manage.releaseClaim}
                        </button>
                      )}
                      {group.isOwner && (
                        <button
                          type="button"
                          className="ghost"
                          onClick={() => openEditParticipant(p)}
                        >
                          {m.secretSanta.manage.editParticipant}
                        </button>
                      )}
                      {group.isOwner && group.status === 'open' && (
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
                  <h2>{m.secretSanta.manage.familiesTitle}</h2>
                  <p className="muted">{m.secretSanta.manage.familiesHelp}</p>
                </div>
              </div>

              <form onSubmit={handleSaveFamily} noValidate style={{ marginBottom: 16 }}>
                <Field
                  label={m.secretSanta.manage.familyNameLabel}
                  placeholder={m.secretSanta.manage.familyNamePlaceholder}
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                  maxLength={80}
                  required
                />
                <div className="field">
                  <label>{m.secretSanta.manage.familyMembersLabel}</label>
                  <div
                    className="ss-chips"
                    role="group"
                    aria-label={m.secretSanta.manage.familyMembersLabel}
                  >
                    {group.participants.map((p) => {
                      const selected = familyMembers.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className={selected ? 'ss-chip active' : 'ss-chip'}
                          aria-pressed={selected}
                          onClick={() => toggleFamilyMember(p.id)}
                        >
                          {selected ? '✓ ' : ''}
                          {p.displayName}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="panel-actions start">
                  <button
                    type="submit"
                    className="primary"
                    disabled={action.busy || !familyName.trim() || familyMembers.length < 2}
                  >
                    <Icon name="plus" />{' '}
                    {editingFamilyId
                      ? m.secretSanta.manage.updateFamily
                      : m.secretSanta.manage.saveFamily}
                  </button>
                  {editingFamilyId && (
                    <button type="button" className="ghost" onClick={resetFamilyForm}>
                      {m.common.cancel}
                    </button>
                  )}
                </div>
              </form>

              {familyGroups.length === 0 ? (
                <p className="muted">{m.secretSanta.manage.noFamilies}</p>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {familyGroups.map((fam) => (
                    <div key={fam.id} className="ss-family-card">
                      <div className="ss-family-head">
                        <div>
                          <strong>{fam.name}</strong>
                          <div className="muted" style={{ fontSize: 12 }}>
                            {f(m.secretSanta.manage.familyMembersCount, {
                              n: String(fam.members.length),
                            })}
                          </div>
                        </div>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="ghost"
                            onClick={() => {
                              setEditingFamilyId(fam.id);
                              setFamilyName(fam.name);
                              setFamilyMembers(fam.participantIds);
                            }}
                          >
                            {m.secretSanta.manage.editParticipant}
                          </button>
                          <button
                            type="button"
                            className="ghost"
                            disabled={action.busy}
                            onClick={() =>
                              void action.run(async () => {
                                const { error } = await api.DELETE(
                                  '/api/v1/secret-santa/groups/{id}/families/{fid}',
                                  { params: { path: { id: group.id, fid: fam.id } } },
                                );
                                if (error) throw error;
                                if (editingFamilyId === fam.id) resetFamilyForm();
                                setNotice(m.secretSanta.manage.familyRemoved);
                                groupQuery.reload();
                              })
                            }
                          >
                            <Icon name="trash" />
                          </button>
                        </div>
                      </div>
                      <div className="ss-badges">
                        {fam.members.map((mem) => (
                          <Badge key={mem.id} tone="accent">
                            {mem.displayName}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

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

          {group.isOwner &&
            group.whatsappBotEnabled &&
            group.participants.some((p) => p.whatsappOptedIn) && (
              <section className="card">
                <div className="card-head">
                  <div>
                    <h2>{m.secretSanta.manage.whatsappNotifyTitle}</h2>
                    <p className="muted">{m.secretSanta.manage.whatsappNotifyHelp}</p>
                  </div>
                </div>
                <form
                  className="ss-inline-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setNotice(null);
                    void action.run(async () => {
                      const { data, error } = await api.POST(
                        '/api/v1/secret-santa/groups/{id}/whatsapp/notify',
                        {
                          params: { path: { id: group.id } },
                          body: { message: waBroadcastMsg.trim() || null },
                        },
                      );
                      if (error || !data) throw error;
                      setWaBroadcastMsg('');
                      setNotice(
                        data.queued > 0
                          ? f(m.secretSanta.manage.whatsappNotifyQueued, {
                              queued: String(data.queued),
                              skipped: String(data.skipped),
                            })
                          : f(m.secretSanta.manage.whatsappNotifySuccess, {
                              sent: String(data.sent),
                              skipped: String(data.skipped),
                            }),
                      );
                    });
                  }}
                  noValidate
                >
                  <input
                    value={waBroadcastMsg}
                    onChange={(e) => setWaBroadcastMsg(e.target.value)}
                    placeholder={m.secretSanta.manage.whatsappNotifyPlaceholder}
                    maxLength={400}
                  />
                  <button type="submit" className="primary" disabled={action.busy}>
                    <Icon name="share" />{' '}
                    {f(m.secretSanta.manage.whatsappNotifyButton, {
                      n: String(group.participants.filter((p) => p.whatsappOptedIn).length),
                    })}
                  </button>
                </form>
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
                  className="ghost"
                  disabled={action.busy}
                  onClick={handleDuplicateGroup}
                >
                  <Icon name="copy" /> {m.secretSanta.manage.duplicateGroup}
                </button>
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
            <Field
              label={m.secretSanta.fields.whatsappPhone}
              type="tel"
              placeholder={m.secretSanta.fields.whatsappPhonePlaceholder}
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
            />
            {group.giftFields
              .filter((field) => field.enabled || Boolean(editPrefs[field.key]))
              .map((field) => {
                const label =
                  m.secretSanta.fields[field.key] +
                  (field.required ? ` (${m.secretSanta.create.requiredBadge})` : '');
                const value = editPrefs[field.key] ?? '';

                if (field.key === 'shoeSize') {
                  return (
                    <ShoeSizePicker
                      key={field.key}
                      label={label}
                      value={value}
                      onChange={(next) => setEditPref('shoeSize', next)}
                      placeholder={m.secretSanta.fields.shoeSizePlaceholder}
                      inputAriaLabel={m.secretSanta.preferences.customSize}
                    />
                  );
                }

                if (field.key === 'style' && group.theme === 'havaianas') {
                  return (
                    <HavaianasStylePicker
                      key={field.key}
                      label={label}
                      value={value}
                      onChange={(next) => setEditPref('style', next)}
                      placeholder={m.secretSanta.fields.stylePlaceholder}
                    />
                  );
                }

                if (field.key === 'wishlist' || field.key === 'notes') {
                  return (
                    <div className="field" key={field.key}>
                      <label>{label}</label>
                      <textarea
                        className="ss-textarea"
                        value={value}
                        onChange={(e) => setEditPref(field.key, e.target.value)}
                        placeholder={
                          field.key === 'wishlist'
                            ? m.secretSanta.fields.wishlistPlaceholder
                            : m.secretSanta.fields.notesPlaceholder
                        }
                      />
                    </div>
                  );
                }

                const placeholderMap: Record<string, string> = {
                  style: m.secretSanta.fields.stylePlaceholder,
                  favoriteColors: m.secretSanta.fields.favoriteColorsPlaceholder,
                  avoidColors: m.secretSanta.fields.avoidColorsPlaceholder,
                  clothingSize: m.secretSanta.fields.clothingSizePlaceholder,
                  links: m.secretSanta.fields.linksPlaceholder,
                };

                return (
                  <Field
                    key={field.key}
                    label={label}
                    value={value}
                    onChange={(e) => setEditPref(field.key, e.target.value)}
                    placeholder={placeholderMap[field.key]}
                  />
                );
              })}
            <FormError error={action.error as ApiError | null} />
            <div className="panel-actions" style={{ flexWrap: 'wrap' }}>
              <button type="button" className="ghost" onClick={() => setEditTarget(null)}>
                {m.common.cancel}
              </button>
              {isAdmin && !editTarget.whatsappOptedIn && (
                <button
                  type="button"
                  className="ss-cyan-btn"
                  disabled={action.busy || !editName.trim() || !editPhone.trim()}
                  onClick={(e) => submitEditParticipant(e, true)}
                >
                  <Icon name="check" /> {m.secretSanta.manage.saveAndForceWhatsappButton}
                </button>
              )}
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

      {confirmResendPending &&
        (() => {
          const pending = group.participants.filter(
            (p) => p.whatsappOptedIn && !p.drawWhatsappSent,
          );
          return (
            <Modal
              title={f(m.secretSanta.manage.resendPendingDrawTitle, { n: String(pending.length) })}
              onClose={() => setConfirmResendPending(false)}
            >
              <p className="muted">{m.secretSanta.manage.resendPendingDrawText}</p>
              {pending.length > 0 && (
                <div style={{ margin: '12px 0' }}>
                  <strong>{m.secretSanta.manage.resendPendingDrawListLabel}</strong>
                  <div className="ss-badges" style={{ marginTop: 8 }}>
                    {pending.map((p) => (
                      <Badge key={p.id} tone="warning">
                        {p.displayName}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
              <FormError error={action.error as ApiError | null} />
              <div className="panel-actions">
                <button
                  type="button"
                  className="ghost"
                  onClick={() => setConfirmResendPending(false)}
                >
                  {m.common.cancel}
                </button>
                <button
                  type="button"
                  className="primary"
                  disabled={action.busy || pending.length === 0}
                  onClick={() => {
                    setNotice(null);
                    void action.run(async () => {
                      const { data, error } = await api.POST(
                        '/api/v1/secret-santa/groups/{id}/whatsapp/resend-draw-pending',
                        { params: { path: { id: group.id } } },
                      );
                      if (error || !data) throw error;
                      setConfirmResendPending(false);
                      setNotice(
                        data.queued > 0
                          ? f(m.secretSanta.manage.resendPendingDrawQueued, {
                              queued: String(data.queued),
                            })
                          : data.sent > 0
                            ? f(m.secretSanta.manage.resendPendingDrawSent, {
                                sent: String(data.sent),
                              })
                            : m.secretSanta.manage.resendPendingDrawNone,
                      );
                      groupQuery.reload();
                    });
                  }}
                >
                  <Icon name="share" />{' '}
                  {f(m.secretSanta.manage.resendPendingDrawConfirm, { n: String(pending.length) })}
                </button>
              </div>
            </Modal>
          );
        })()}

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
