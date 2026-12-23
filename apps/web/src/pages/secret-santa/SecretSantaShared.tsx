import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '../../api/schema';
import { Icon } from '../../components/Icon';
import { Badge, Checkbox, ErrorAlert, Field, FormError, SuccessAlert } from '../../components/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { formatDate, formatMoney } from '../../lib/format';
import { useAction } from '../../lib/hooks';

export type GiftFieldConfig = components['schemas']['GiftFieldConfigResponseDto'];
export type GiftPreferences = components['schemas']['GiftPreferencesResponseDto'];
export type MyParticipant = components['schemas']['MyParticipantDto'];
export type QuestionsList = components['schemas']['QuestionsListDto'];
export type SecretSantaTheme = components['schemas']['GroupSummaryDto']['theme'];
export type SecretSantaStatus = components['schemas']['GroupSummaryDto']['status'];

export const SHOE_SIZES = ['33/34', '35/36', '37/38', '39/40', '41/42', '43/44', '45/46'] as const;
export const HAVAIANAS_STYLES = [
  'Tradicional',
  'Top',
  'Slim',
  'Slide',
  'Quadrada',
  'Brasil Logo',
] as const;

export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function formatBudgetRange(
  lang: 'en' | 'pt-BR',
  minCents: number | null,
  maxCents: number | null,
): string | null {
  if (minCents == null && maxCents == null) return null;
  if (minCents != null && maxCents != null) {
    return `${formatMoney(lang, minCents, 'BRL')} – ${formatMoney(lang, maxCents, 'BRL')}`;
  }
  if (minCents != null) return `≥ ${formatMoney(lang, minCents, 'BRL')}`;
  return `≤ ${formatMoney(lang, maxCents!, 'BRL')}`;
}

export function ThemeBadge({ theme }: { theme: SecretSantaTheme }) {
  const { m } = useI18n();
  return (
    <Badge tone={theme === 'havaianas' ? 'accent' : 'neutral'}>{m.secretSanta.themes[theme]}</Badge>
  );
}

export function ComicPublicBanner() {
  const { lang } = useI18n();
  const items =
    lang === 'pt-BR'
      ? ['PAPELZIN!', 'AMIGO HAVAIANA', 'SOU EU!', 'PERGUNTAS ANÔNIMAS', 'SIGILO TOTAL']
      : ['PAPELZIN!', 'AMIGO HAVAIANA', 'THAT’S ME!', 'ANONYMOUS Q&A', 'ZERO SPOILERS'];
  return (
    <div className="ss-ribbon" aria-hidden="true">
      {items.map((item) => (
        <span key={item}>● {item}</span>
      ))}
    </div>
  );
}

export function StatusBadge({ status }: { status: SecretSantaStatus }) {
  const { m } = useI18n();
  const tone = status === 'drawn' ? 'success' : status === 'finished' ? 'neutral' : 'warning';
  return <Badge tone={tone}>{m.secretSanta.statuses[status]}</Badge>;
}

export function GroupMetaLine({
  eventDate,
  eventLocation,
  budgetMinCents,
  budgetMaxCents,
}: {
  eventDate: string | null;
  eventLocation: string | null;
  budgetMinCents: number | null;
  budgetMaxCents: number | null;
}) {
  const { lang } = useI18n();
  const budget = formatBudgetRange(lang, budgetMinCents, budgetMaxCents);
  const parts = [eventDate ? formatDate(lang, eventDate) : null, eventLocation, budget].filter(
    Boolean,
  );
  if (parts.length === 0) return null;
  return <p className="muted">{parts.join(' · ')}</p>;
}

/**
 * Formulário de preferências de presente (com destaque para numeração e modelo no Amigo Havaiana).
 */
export function GiftPreferencesForm({
  theme,
  giftFields,
  participant,
  onSave,
}: {
  theme: SecretSantaTheme;
  giftFields: GiftFieldConfig[];
  participant: MyParticipant;
  onSave: (payload: {
    displayName: string;
    nickname: string | null;
    giftPreferences: GiftPreferences;
  }) => Promise<void>;
}) {
  const { m } = useI18n();
  const action = useAction();
  const [saved, setSaved] = useState(false);

  const [displayName, setDisplayName] = useState(participant.displayName);
  const [nickname, setNickname] = useState(participant.nickname ?? '');
  const [prefs, setPrefs] = useState<GiftPreferences>(participant.giftPreferences);

  useEffect(() => {
    setDisplayName(participant.displayName);
    setNickname(participant.nickname ?? '');
    setPrefs(participant.giftPreferences);
  }, [participant]);

  const enabledFields = giftFields.filter((f) => f.enabled);
  const setPref = (key: keyof GiftPreferences, value: string) => {
    setSaved(false);
    setPrefs((prev) => ({ ...prev, [key]: value || null }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    void action.run(async () => {
      await onSave({
        displayName: displayName.trim(),
        nickname: nickname.trim() || null,
        giftPreferences: prefs,
      });
      setSaved(true);
    });
  };

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>{m.secretSanta.preferences.title}</h2>
          <p className="muted">{m.secretSanta.preferences.help}</p>
        </div>
        <Badge tone={participant.giftInfoCompleted ? 'success' : 'warning'}>
          {participant.giftInfoCompleted
            ? m.secretSanta.preferences.complete
            : m.secretSanta.preferences.incomplete}
        </Badge>
      </div>

      <form onSubmit={submit} noValidate>
        <div className="ss-form-row">
          <Field
            label={m.secretSanta.fields.displayName}
            value={displayName}
            onChange={(e) => {
              setSaved(false);
              setDisplayName(e.target.value);
            }}
            required
          />
          <Field
            label={m.secretSanta.fields.nickname}
            value={nickname}
            onChange={(e) => {
              setSaved(false);
              setNickname(e.target.value);
            }}
          />
        </div>

        {enabledFields.map((field) => {
          const label =
            m.secretSanta.fields[field.key] +
            (field.required ? ` (${m.secretSanta.create.requiredBadge})` : '');
          const value = prefs[field.key] ?? '';

          if (field.key === 'shoeSize') {
            return (
              <div className="field" key={field.key}>
                <label>{label}</label>
                <div className="ss-chips" role="group" aria-label={label}>
                  {SHOE_SIZES.map((size) => (
                    <button
                      key={size}
                      type="button"
                      className={value === size ? 'ss-chip active' : 'ss-chip'}
                      onClick={() => setPref('shoeSize', value === size ? '' : size)}
                    >
                      {size}
                    </button>
                  ))}
                </div>
                <input
                  value={value}
                  onChange={(e) => setPref('shoeSize', e.target.value)}
                  placeholder={m.secretSanta.fields.shoeSizePlaceholder}
                  aria-label={m.secretSanta.preferences.customSize}
                />
              </div>
            );
          }

          if (field.key === 'style' && theme === 'havaianas') {
            return (
              <div className="field" key={field.key}>
                <label>{label}</label>
                <div className="ss-chips" role="group" aria-label={label}>
                  {HAVAIANAS_STYLES.map((style) => (
                    <button
                      key={style}
                      type="button"
                      className={value === style ? 'ss-chip active' : 'ss-chip'}
                      onClick={() => setPref('style', value === style ? '' : style)}
                    >
                      {style}
                    </button>
                  ))}
                </div>
                <input
                  value={value}
                  onChange={(e) => setPref('style', e.target.value)}
                  placeholder={m.secretSanta.fields.stylePlaceholder}
                />
              </div>
            );
          }

          if (field.key === 'wishlist' || field.key === 'notes') {
            return (
              <div className="field" key={field.key}>
                <label>{label}</label>
                <textarea
                  className="ss-textarea"
                  value={value}
                  onChange={(e) => setPref(field.key, e.target.value)}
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
              onChange={(e) => setPref(field.key, e.target.value)}
              placeholder={placeholderMap[field.key]}
            />
          );
        })}

        <FormError error={action.error} />
        {saved && <SuccessAlert>{m.secretSanta.preferences.saved}</SuccessAlert>}

        <div className="panel-actions start">
          <button type="submit" disabled={action.busy || !displayName.trim()}>
            {m.common.save}
          </button>
        </div>
      </form>
    </section>
  );
}

/**
 * Cartão de sorteio/revelação com proteção anti-spoiler (Mostrar/Esconder) e ficha do presente.
 */
export function RevealCard({
  status,
  participant,
  onReveal,
  onToggleBought,
}: {
  status: SecretSantaStatus;
  participant: MyParticipant;
  onReveal: () => Promise<void>;
  onToggleBought: (giftBought: boolean) => Promise<void>;
}) {
  const { m } = useI18n();
  const revealAction = useAction();
  const boughtAction = useAction();
  // Começa escondido em visitas futuras para evitar spoiler se alguém olhar o celular
  const [visible, setVisible] = useState(false);

  if (status === 'open') {
    return (
      <section className="ss-slip">
        <h2>{m.secretSanta.reveal.waitingTitle}</h2>
        <p className="muted">{m.secretSanta.reveal.waitingText}</p>
      </section>
    );
  }

  if (!participant.revealed || !participant.assignedTo) {
    return (
      <section className="ss-slip">
        <h2>{m.secretSanta.reveal.readyTitle}</h2>
        <p className="muted">{m.secretSanta.reveal.readyText}</p>
        <ErrorAlert error={revealAction.error} />
        <div className="panel-actions" style={{ justifyContent: 'center', marginTop: 14 }}>
          <button
            type="button"
            className="primary"
            disabled={revealAction.busy}
            onClick={() =>
              void revealAction.run(async () => {
                await onReveal();
                setVisible(true);
              })
            }
          >
            <Icon name="gift" />{' '}
            {revealAction.busy
              ? m.secretSanta.reveal.drawingButton
              : m.secretSanta.reveal.drawButton}
          </button>
        </div>
      </section>
    );
  }

  const target = participant.assignedTo;
  const prefs = target.giftPreferences;
  const rows: Array<{ label: string; value: string; highlight?: boolean }> = [
    prefs.shoeSize
      ? { label: m.secretSanta.fields.shoeSize, value: prefs.shoeSize, highlight: true }
      : null,
    prefs.style ? { label: m.secretSanta.fields.style, value: prefs.style } : null,
    prefs.favoriteColors
      ? { label: m.secretSanta.fields.favoriteColors, value: prefs.favoriteColors }
      : null,
    prefs.avoidColors
      ? { label: m.secretSanta.fields.avoidColors, value: prefs.avoidColors }
      : null,
    prefs.clothingSize
      ? { label: m.secretSanta.fields.clothingSize, value: prefs.clothingSize }
      : null,
    prefs.wishlist ? { label: m.secretSanta.fields.wishlist, value: prefs.wishlist } : null,
    prefs.links ? { label: m.secretSanta.fields.links, value: prefs.links } : null,
    prefs.notes ? { label: m.secretSanta.fields.notes, value: prefs.notes } : null,
  ].filter((item): item is { label: string; value: string; highlight?: boolean } => item !== null);

  return (
    <section className="ss-slip">
      <h2>{m.secretSanta.reveal.title}</h2>
      {!visible ? (
        <>
          <p className="muted">{m.secretSanta.reveal.hiddenHint}</p>
          <div className="panel-actions" style={{ justifyContent: 'center', marginTop: 12 }}>
            <button type="button" onClick={() => setVisible(true)}>
              <Icon name="eye" /> {m.secretSanta.reveal.showButton}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="ss-slip-name">
            {target.displayName}
            {target.nickname ? ` (${target.nickname})` : ''}
          </div>
          <div className="ss-slip-gift">
            <strong>{m.secretSanta.reveal.giftCardTitle}</strong>
            {rows.length === 0 ? (
              <p className="muted" style={{ marginTop: 8 }}>
                {m.secretSanta.reveal.noGiftInfoYet}
              </p>
            ) : (
              <dl>
                {rows.map((row) => (
                  <div key={row.label} style={{ display: 'contents' }}>
                    <dt>{row.label}</dt>
                    <dd>
                      {row.highlight ? (
                        <span className="ss-size-highlight">{row.value}</span>
                      ) : (
                        row.value
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            )}

            <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
              <Checkbox
                label={m.secretSanta.reveal.giftBought}
                checked={participant.giftBought}
                disabled={boughtAction.busy}
                onChange={(e) => void boughtAction.run(() => onToggleBought(e.target.checked))}
              />
              <ErrorAlert error={boughtAction.error} />
            </div>
          </div>

          <div className="panel-actions" style={{ justifyContent: 'center', marginTop: 14 }}>
            <button type="button" className="ghost" onClick={() => setVisible(false)}>
              <Icon name="eyeOff" /> {m.secretSanta.reveal.hideButton}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

/**
 * Painel de perguntas anônimas (enviadas ao sorteado e recebidas de quem me tirou).
 */
export function AnonymousQuestionsPanel({
  revealed,
  questions,
  onAsk,
  onAnswer,
}: {
  revealed: boolean;
  questions: QuestionsList;
  onAsk: (question: string) => Promise<void>;
  onAnswer: (questionId: string, answer: string) => Promise<void>;
}) {
  const { m } = useI18n();
  const askAction = useAction();
  const answerAction = useAction();
  const [questionText, setQuestionText] = useState('');
  const [sentNotice, setSentNotice] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const submitQuestion = (e: FormEvent) => {
    e.preventDefault();
    if (!questionText.trim()) return;
    setSentNotice(false);
    void askAction.run(async () => {
      await onAsk(questionText.trim());
      setQuestionText('');
      setSentNotice(true);
    });
  };

  return (
    <div className="ss-qa-grid">
      <section className="card">
        <div className="card-head">
          <div>
            <h2>{m.secretSanta.questions.askTitle}</h2>
            <p className="muted">{m.secretSanta.questions.askHelp}</p>
          </div>
        </div>

        {!revealed ? (
          <p className="muted">{m.secretSanta.questions.askBeforeReveal}</p>
        ) : (
          <form onSubmit={submitQuestion} noValidate style={{ marginBottom: 16 }}>
            <div className="field">
              <textarea
                className="ss-textarea"
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                placeholder={m.secretSanta.questions.askPlaceholder}
                maxLength={500}
              />
            </div>
            <FormError error={askAction.error} />
            {sentNotice && <SuccessAlert>{m.secretSanta.questions.sentSuccess}</SuccessAlert>}
            <button type="submit" disabled={askAction.busy || !questionText.trim()}>
              <Icon name="message" /> {m.secretSanta.questions.askButton}
            </button>
          </form>
        )}

        {questions.sent.length === 0 ? (
          <p className="muted">{m.secretSanta.questions.sentEmpty}</p>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {questions.sent.map((q) => (
              <div key={q.id} className="ss-qa-item">
                <div>{q.question}</div>
                <div className="ss-qa-answer">
                  {q.answer ? (
                    q.answer
                  ) : (
                    <span className="muted">{m.secretSanta.questions.waitingAnswer}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <div>
            <h2>{m.secretSanta.questions.receivedTitle}</h2>
            <p className="muted">{m.secretSanta.questions.receivedHelp}</p>
          </div>
        </div>

        <ErrorAlert error={answerAction.error} />

        {questions.received.length === 0 ? (
          <p className="muted">{m.secretSanta.questions.receivedEmpty}</p>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {questions.received.map((q) => (
              <div key={q.id} className="ss-qa-item">
                <div>{q.question}</div>
                {q.answer ? (
                  <div className="ss-qa-answer">{q.answer}</div>
                ) : (
                  <form
                    className="ss-inline-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const text = (drafts[q.id] ?? '').trim();
                      if (!text) return;
                      void answerAction.run(async () => {
                        await onAnswer(q.id, text);
                        setDrafts((prev) => ({ ...prev, [q.id]: '' }));
                      });
                    }}
                  >
                    <input
                      value={drafts[q.id] ?? ''}
                      onChange={(e) => setDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      placeholder={m.secretSanta.questions.answerPlaceholder}
                      maxLength={500}
                    />
                    <button
                      type="submit"
                      disabled={answerAction.busy || !(drafts[q.id] ?? '').trim()}
                    >
                      {m.secretSanta.questions.answerButton}
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
