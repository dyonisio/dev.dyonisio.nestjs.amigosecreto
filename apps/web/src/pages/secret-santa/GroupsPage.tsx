import { Link } from 'react-router';
import { api } from '../../api/client';
import { Icon } from '../../components/Icon';
import { Badge, ErrorAlert, PageHeader } from '../../components/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { formatDate } from '../../lib/format';
import { useQuery } from '../../lib/hooks';
import { formatBudgetRange, StatusBadge, ThemeBadge } from './SecretSantaShared';

export function GroupsPage() {
  const { m, f, lang } = useI18n();
  const q = useQuery(() => api.GET('/api/v1/secret-santa/groups'), []);
  const groups = q.data ?? [];

  return (
    <>
      <PageHeader
        title={m.secretSanta.title}
        subtitle={m.secretSanta.subtitle}
        actions={
          <Link className="button" to="/groups/new">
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
            <Link className="button" to="/groups/new">
              <Icon name="plus" /> {m.secretSanta.newGroup}
            </Link>
          </div>
        </section>
      )}

      {groups.length > 0 && (
        <div className="ss-grid">
          {groups.map((g) => {
            const budget = formatBudgetRange(lang, g.budgetMinCents, g.budgetMaxCents);
            return (
              <Link key={g.id} to={`/groups/${g.id}`} className="ss-group-card">
                <div className="ss-badges">
                  <ThemeBadge theme={g.theme} />
                  <StatusBadge status={g.status} />
                  {g.isOwner && <Badge>{m.secretSanta.organizer}</Badge>}
                  {g.pendingClaimCount > 0 && g.isOwner && (
                    <Badge tone="warning">
                      {g.pendingClaimCount} {m.secretSanta.claimStatuses.pending}
                    </Badge>
                  )}
                </div>

                <h3>{g.name}</h3>

                {(g.eventDate || g.eventLocation || budget) && (
                  <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                    {[g.eventDate ? formatDate(lang, g.eventDate) : null, g.eventLocation, budget]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}

                <div className="ss-stats">
                  <span>
                    {f(m.secretSanta.participantsCount, { n: String(g.participantCount) })}
                  </span>
                  <span>
                    {f(m.secretSanta.giftReadyCount, {
                      done: String(g.giftInfoCompletedCount),
                      total: String(g.participantCount),
                    })}
                  </span>
                  {g.status !== 'open' && (
                    <span>
                      {f(m.secretSanta.revealedCount, {
                        done: String(g.revealedCount),
                        total: String(g.participantCount),
                      })}
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
