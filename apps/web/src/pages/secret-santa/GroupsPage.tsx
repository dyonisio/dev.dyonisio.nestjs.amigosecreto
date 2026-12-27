import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/client';
import type { components } from '../../api/schema';
import { useAuth } from '../../auth/AuthProvider';
import { Icon } from '../../components/Icon';
import { Badge, ErrorAlert, Field, FormError, PageHeader, SuccessAlert } from '../../components/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { formatDate } from '../../lib/format';
import { useAction, useQuery } from '../../lib/hooks';
import { formatBudgetRange, StatusBadge } from './SecretSantaShared';

type GroupSummary = components['schemas']['GroupSummaryDto'];

/** Card de grupo estilizado como capa de HQ (combinando com a identidade visual do Papelzin). */
export function GroupCoverCard({
  group: g,
  issueNumber,
}: {
  group: GroupSummary;
  issueNumber: number;
}) {
  const { m, f, lang } = useI18n();
  const pt = lang === 'pt-BR';
  const budget = formatBudgetRange(lang, g.budgetMinCents, g.budgetMaxCents);
  const giftPct =
    g.participantCount > 0 ? Math.round((g.giftInfoCompletedCount / g.participantCount) * 100) : 0;

  return (
    <Link to={`/groups/${g.id}`} className="ss-cover-card">
      <div className="ss-cover-bar">
        <span>{m.secretSanta.themes[g.theme]}</span>
        <span>#{String(issueNumber).padStart(2, '0')}</span>
      </div>

      <div className={`ss-cover-art is-${g.theme}`}>
        <div className="ss-badges">
          <StatusBadge status={g.status} />
          {g.isOwner && <Badge>{m.secretSanta.organizer}</Badge>}
          {g.pendingClaimCount > 0 && g.isOwner && (
            <Badge tone="warning">
              {g.pendingClaimCount} {m.secretSanta.claimStatuses.pending}
            </Badge>
          )}
        </div>
        <h3>{g.name}</h3>
      </div>

      <div className="ss-cover-body">
        {(g.eventDate || g.eventLocation || budget) && (
          <p className="muted" style={{ margin: 0, fontSize: 12, fontWeight: 600 }}>
            {[g.eventDate ? formatDate(lang, g.eventDate) : null, g.eventLocation, budget]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}

        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 12,
              fontWeight: 600,
              marginBottom: 4,
            }}
          >
            <span>
              {f(m.secretSanta.giftReadyCount, {
                done: String(g.giftInfoCompletedCount),
                total: String(g.participantCount),
              })}
            </span>
            <span>{giftPct}%</span>
          </div>
          <div className="ss-progress" aria-hidden="true">
            <span style={{ width: `${giftPct}%` }} />
          </div>
        </div>

        <div className="ss-stats" style={{ borderTop: 0, paddingTop: 0 }}>
          <span>{f(m.secretSanta.participantsCount, { n: String(g.participantCount) })}</span>
          {g.status !== 'open' && (
            <span>
              {f(m.secretSanta.revealedCount, {
                done: String(g.revealedCount),
                total: String(g.participantCount),
              })}
            </span>
          )}
        </div>

        <div className="ss-cover-cta">
          <span>{pt ? 'Abrir sorteio' : 'Open group'}</span>
          <span aria-hidden="true">→</span>
        </div>
      </div>
    </Link>
  );
}

export function GroupsPage() {
  const { user } = useAuth();
  const { m, f } = useI18n();
  const q = useQuery(() => api.GET('/api/v1/secret-santa/groups'), []);
  const groups = q.data ?? [];
  const isAdmin = user?.role === 'admin';

  const testAction = useAction();
  const [testPhone, setTestPhone] = useState('');
  const [testMessage, setTestMessage] = useState('');
  const [testNotice, setTestNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSendTest = (e: FormEvent) => {
    e.preventDefault();
    if (!testPhone.trim()) return;
    setTestNotice(null);
    void testAction.run(async () => {
      const { data, error } = await api.POST('/api/v1/secret-santa/admin/whatsapp/test', {
        body: {
          whatsappPhone: testPhone.trim(),
          message: testMessage.trim() || null,
        },
      });
      if (error || !data) throw error;
      setTestNotice({
        ok: data.sent,
        text: data.sent
          ? f(m.secretSanta.manage.adminTestWaSent, { chatId: data.chatId })
          : f(m.secretSanta.manage.adminTestWaFailed, { chatId: data.chatId }),
      });
    });
  };

  return (
    <>
      <PageHeader
        title={m.secretSanta.title}
        subtitle={m.secretSanta.subtitle}
        actions={
          <Link className="button primary" to="/groups/new">
            <Icon name="plus" /> {m.secretSanta.newGroup}
          </Link>
        }
      />

      <ErrorAlert error={q.error} />

      {q.loading && !q.data && <p className="muted">{m.common.loading}</p>}

      {q.data && groups.length === 0 && (
        <section className="card" style={{ textAlign: 'center', padding: 36 }}>
          <h2>{m.secretSanta.emptyTitle}</h2>
          <p className="muted">{m.secretSanta.emptyText}</p>
          <div className="panel-actions" style={{ justifyContent: 'center', marginTop: 16 }}>
            <Link className="button primary" to="/groups/new?theme=havaianas">
              <Icon name="gift" /> {m.secretSanta.newGroup}
            </Link>
          </div>
        </section>
      )}

      {groups.length > 0 && (
        <div className="ss-grid">
          {groups.map((g, idx) => (
            <GroupCoverCard key={g.id} group={g} issueNumber={idx + 1} />
          ))}
        </div>
      )}

      {isAdmin && (
        <section className="card" style={{ marginTop: 24 }}>
          <div className="card-head">
            <div>
              <h2>{m.secretSanta.manage.adminTestWaTitle}</h2>
              <p className="muted">{m.secretSanta.manage.adminTestWaHelp}</p>
            </div>
            <Badge tone="accent">ADMIN</Badge>
          </div>
          <form onSubmit={handleSendTest} noValidate>
            <div className="ss-form-row">
              <Field
                label={m.secretSanta.fields.whatsappPhone}
                type="tel"
                placeholder={m.secretSanta.fields.whatsappPhonePlaceholder}
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                required
              />
              <Field
                label={m.secretSanta.manage.adminTestWaMessageLabel}
                placeholder={m.secretSanta.manage.adminTestWaMessagePlaceholder}
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                maxLength={400}
              />
            </div>
            <FormError error={testAction.error} />
            {testNotice &&
              (testNotice.ok ? (
                <SuccessAlert>{testNotice.text}</SuccessAlert>
              ) : (
                <p className="alert error" role="alert">
                  {testNotice.text}
                </p>
              ))}
            <div className="panel-actions start">
              <button
                type="submit"
                className="primary"
                disabled={testAction.busy || !testPhone.trim()}
              >
                <Icon name="share" /> {m.secretSanta.manage.adminTestWaButton}
              </button>
            </div>
          </form>
        </section>
      )}
    </>
  );
}
