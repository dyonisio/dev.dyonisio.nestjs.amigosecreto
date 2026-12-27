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
export type WhatsappOptIn = components['schemas']['WhatsappOptInDto'];
export type SecretSantaTheme = components['schemas']['GroupSummaryDto']['theme'];
export type SecretSantaStatus = components['schemas']['GroupSummaryDto']['status'];

export type ShoeSizeCategory = 'adult' | 'kids' | 'baby';

export interface ShoeSizeOption {
  value: string;
  label: string;
  ageHintPt?: string;
  ageHintEn?: string;
}

export const SHOE_SIZE_GROUPS: Record<ShoeSizeCategory, readonly ShoeSizeOption[]> = {
  adult: [
    { value: '33/34', label: '33/34' },
    { value: '35/36', label: '35/36' },
    { value: '37/38', label: '37/38' },
    { value: '39/40', label: '39/40' },
    { value: '41/42', label: '41/42' },
    { value: '43/44', label: '43/44' },
    { value: '45/46', label: '45/46' },
  ],
  kids: [
    { value: '23/24 (Kids)', label: '23/24' },
    { value: '25/26', label: '25/26' },
    { value: '27/28', label: '27/28' },
    { value: '29/30', label: '29/30' },
    { value: '31/32', label: '31/32' },
  ],
  baby: [
    { value: '17/18 (Baby)', label: '17/18', ageHintPt: '~6–12m', ageHintEn: '~6–12m' },
    { value: '19 (Baby)', label: '19', ageHintPt: '~1 ano', ageHintEn: '~1 yr' },
    { value: '20 (Baby)', label: '20', ageHintPt: '~1–1,5a', ageHintEn: '~1–1.5y' },
    { value: '21 (Baby)', label: '21', ageHintPt: '~1,5–2a', ageHintEn: '~1.5–2y' },
    { value: '22 (Baby)', label: '22', ageHintPt: '~2 anos', ageHintEn: '~2 yrs' },
    { value: '23/24 (Baby)', label: '23/24', ageHintPt: '~2–3 anos', ageHintEn: '~2–3 yrs' },
  ],
};

export const SHOE_SIZES = [
  ...SHOE_SIZE_GROUPS.baby.map((o) => o.value),
  ...SHOE_SIZE_GROUPS.kids.map((o) => o.value),
  ...SHOE_SIZE_GROUPS.adult.map((o) => o.value),
] as const;

export interface HavaianasStyleOption {
  label: string;
  value: string;
  hintPt?: string;
  hintEn?: string;
}

export const HAVAIANAS_STYLE_OPTIONS: readonly HavaianasStyleOption[] = [
  { label: 'Tradicional', value: 'Tradicional' },
  { label: 'Top', value: 'Top' },
  { label: 'Slim', value: 'Slim' },
  { label: 'Baby (com elástico)', value: 'Baby (com elástico)' },
  { label: 'Kids', value: 'Kids' },
  { label: 'Slide', value: 'Slide' },
  {
    label: 'Quadrada (Square)',
    value: 'Quadrada (Square — bico levemente quadrado)',
    hintPt:
      '💡 Modelo Square (bico levemente quadrado com cantinhos arredondados — não é 100% reto).',
    hintEn: '💡 Square model (slightly squared toe with rounded corners — not a sharp 90° square).',
  },
  { label: 'Brasil Logo', value: 'Brasil Logo' },
];

export function HavaianasStylePicker({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
}) {
  const { lang } = useI18n();
  const isSelected = (opt: HavaianasStyleOption) => {
    const trimmed = value.trim().toLowerCase();
    if (!trimmed) return false;
    if (trimmed === opt.value.toLowerCase() || trimmed === opt.label.toLowerCase()) return true;
    return opt.label.startsWith('Quadrada') && trimmed === 'quadrada';
  };
  const activeOption = HAVAIANAS_STYLE_OPTIONS.find(isSelected);
  const activeHint = activeOption
    ? lang === 'pt-BR'
      ? activeOption.hintPt
      : activeOption.hintEn
    : undefined;

  return (
    <div className="field">
      <label>{label}</label>
      <div className="ss-chips" role="group" aria-label={label}>
        {HAVAIANAS_STYLE_OPTIONS.map((opt) => {
          const active = isSelected(opt);
          return (
            <button
              key={opt.label}
              type="button"
              className={active ? 'ss-chip active' : 'ss-chip'}
              onClick={() => onChange(active ? '' : opt.value)}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      {activeHint && <small className="hint">{activeHint}</small>}
    </div>
  );
}

function detectShoeCategory(value: string): ShoeSizeCategory {
  const lower = value.trim().toLowerCase();
  if (!lower) return 'adult';
  if (lower.includes('baby') || lower.includes('bebê') || lower.includes('elástico')) return 'baby';
  if (lower.includes('kids') || lower.includes('infantil')) return 'kids';
  const match = lower.match(/^(\d{2})/);
  if (match) {
    const num = Number(match[1]);
    if (num <= 22) return 'baby';
    if (num <= 32) return 'kids';
  }
  return 'adult';
}

/**
 * Seletor de numeração de Havaianas/calçado dividido em Adulto, Infantil e Baby (com elástico),
 * além de campo livre para qualquer outro número (ex.: 15/16 ou 47/48).
 */
export function ShoeSizePicker({
  label,
  value,
  onChange,
  placeholder,
  inputAriaLabel,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  inputAriaLabel?: string;
}) {
  const { lang } = useI18n();
  const pt = lang === 'pt-BR';
  const [category, setCategory] = useState<ShoeSizeCategory>(() => detectShoeCategory(value));

  useEffect(() => {
    if (value.trim()) {
      setCategory(detectShoeCategory(value));
    }
  }, [value]);

  const categories: Array<{ id: ShoeSizeCategory; label: string }> = [
    { id: 'adult', label: pt ? 'Adulto (33–46)' : 'Adult (33–46)' },
    { id: 'kids', label: pt ? 'Infantil (23–32)' : 'Kids (23–32)' },
    { id: 'baby', label: pt ? 'Baby · c/ elástico (17–24)' : 'Baby · strap (17–24)' },
  ];

  const options = SHOE_SIZE_GROUPS[category];
  const helperText =
    category === 'baby'
      ? pt
        ? 'Linha Baby (geralmente com elástico atrás): ideal para bebês de ~6 meses a 3 anos.'
        : 'Havaianas Baby line (with heel strap): ideal for toddlers (~6 months to 3 years).'
      : category === 'kids'
        ? pt
          ? 'Linha Infantil / Kids (sem elástico atrás, do 23/24 ao 31/32).'
          : 'Havaianas Kids line (without heel strap, 23/24 to 31/32).'
        : null;

  return (
    <div className="field">
      <label>{label}</label>
      <div className="ss-size-tabs" role="tablist" aria-label={label}>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            role="tab"
            aria-selected={category === cat.id}
            className={category === cat.id ? 'ss-size-tab active' : 'ss-size-tab'}
            onClick={() => setCategory(cat.id)}
          >
            {cat.label}
          </button>
        ))}
      </div>
      <div className="ss-chips" role="group" aria-label={label}>
        {options.map((opt) => {
          const hint = pt ? opt.ageHintPt : opt.ageHintEn;
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              className={active ? 'ss-chip active' : 'ss-chip'}
              onClick={() => onChange(active ? '' : opt.value)}
            >
              <span>{opt.label}</span>
              {hint && <small className="ss-chip-hint">{hint}</small>}
            </button>
          );
        })}
      </div>
      {helperText && <p className="ss-size-hint">{helperText}</p>}
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={inputAriaLabel ?? label}
      />
    </div>
  );
}

export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export interface SavedGuestAccess {
  token: string;
  displayName: string;
  participantId: string;
}

export function saveGuestAccess(groupId: string, access: SavedGuestAccess): void {
  try {
    localStorage.setItem(`papelzin.guest.v2.${groupId}`, JSON.stringify(access));
  } catch {
    // ignore storage quota errors
  }
}

export function loadGuestAccess(groupId: string): SavedGuestAccess | null {
  try {
    const raw = localStorage.getItem(`papelzin.guest.v2.${groupId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedGuestAccess>;
    if (typeof parsed.token === 'string' && typeof parsed.displayName === 'string') {
      return {
        token: parsed.token,
        displayName: parsed.displayName,
        participantId: typeof parsed.participantId === 'string' ? parsed.participantId : '',
      };
    }
    return null;
  } catch {
    return null;
  }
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
  // Depois de preenchido, começa minimizado para deixar o painel limpo e destacar as perguntas anônimas
  const [expanded, setExpanded] = useState(!participant.giftInfoCompleted);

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
      setExpanded(false);
    });
  };

  const summaryBadges = [
    prefs.shoeSize
      ? { label: m.secretSanta.fields.shoeSize, value: prefs.shoeSize, main: true }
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
  ].filter((x): x is { label: string; value: string; main?: boolean } => x !== null);

  const summaryNotes = [
    prefs.wishlist ? { label: m.secretSanta.fields.wishlist, value: prefs.wishlist } : null,
    prefs.notes ? { label: m.secretSanta.fields.notes, value: prefs.notes } : null,
  ].filter((x): x is { label: string; value: string } => x !== null);

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>{m.secretSanta.preferences.title}</h2>
          <p className="muted">{m.secretSanta.preferences.help}</p>
        </div>
        <div className="ss-badges">
          <Badge tone={participant.giftInfoCompleted ? 'success' : 'warning'}>
            {participant.giftInfoCompleted
              ? m.secretSanta.preferences.complete
              : m.secretSanta.preferences.incomplete}
          </Badge>
          {!expanded ? (
            <button type="button" className="ghost" onClick={() => setExpanded(true)}>
              {m.secretSanta.preferences.editButton}
            </button>
          ) : (
            participant.giftInfoCompleted && (
              <button type="button" className="ghost" onClick={() => setExpanded(false)}>
                {m.secretSanta.preferences.collapseButton}
              </button>
            )
          )}
        </div>
      </div>

      {!expanded ? (
        <div className="ss-prefs-summary">
          {saved && <SuccessAlert>{m.secretSanta.preferences.saved}</SuccessAlert>}
          <div className="ss-badges">
            <Badge tone="neutral">
              {displayName}
              {nickname ? ` (${nickname})` : ''}
            </Badge>
            {summaryBadges.map((item) =>
              item.main ? (
                <span key={item.label} className="ss-size-highlight">
                  {item.value}
                </span>
              ) : (
                <Badge key={item.label} tone="neutral">
                  {item.value}
                </Badge>
              ),
            )}
          </div>
          {summaryNotes.map((item) => (
            <p key={item.label} className="ss-prefs-note">
              <strong>{item.label}:</strong> {item.value}
            </p>
          ))}
        </div>
      ) : (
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
                <ShoeSizePicker
                  key={field.key}
                  label={label}
                  value={value}
                  onChange={(next) => setPref('shoeSize', next)}
                  placeholder={m.secretSanta.fields.shoeSizePlaceholder}
                  inputAriaLabel={m.secretSanta.preferences.customSize}
                />
              );
            }

            if (field.key === 'style' && theme === 'havaianas') {
              return (
                <HavaianasStylePicker
                  key={field.key}
                  label={label}
                  value={value}
                  onChange={(next) => setPref('style', next)}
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
            {participant.giftInfoCompleted && (
              <button type="button" className="ghost" onClick={() => setExpanded(false)}>
                {m.secretSanta.preferences.collapseButton}
              </button>
            )}
          </div>
        </form>
      )}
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
  assignedTargetName,
  questions,
  onAsk,
  onAnswer,
}: {
  revealed: boolean;
  assignedTargetName?: string | null;
  questions: QuestionsList;
  onAsk: (question: string) => Promise<void>;
  onAnswer: (questionId: string, answer: string) => Promise<void>;
}) {
  const { m, f } = useI18n();
  const askAction = useAction();
  const answerAction = useAction();
  const [questionText, setQuestionText] = useState('');
  const [sentNotice, setSentNotice] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const unansweredCount = questions.received.filter((q) => !q.answer).length;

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
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="ss-qa-grid">
        <section className={unansweredCount > 0 ? 'card ss-qa-card-alert' : 'card'}>
          <div className="card-head">
            <div>
              <h2>{m.secretSanta.questions.receivedTitle}</h2>
              <p className="muted">{m.secretSanta.questions.receivedHelp}</p>
            </div>
            <Badge
              tone={
                unansweredCount > 0
                  ? 'accent'
                  : questions.received.length > 0
                    ? 'success'
                    : 'neutral'
              }
            >
              {unansweredCount > 0
                ? f(m.secretSanta.questions.newCount, { n: String(unansweredCount) })
                : questions.received.length > 0
                  ? f(m.secretSanta.questions.allAnswered, {
                      n: String(questions.received.length),
                    })
                  : m.secretSanta.questions.noneReceived}
            </Badge>
          </div>

          <ErrorAlert error={answerAction.error} />

          {questions.received.length === 0 ? (
            <p className="muted">{m.secretSanta.questions.receivedEmpty}</p>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {questions.received.map((q) => (
                <div key={q.id} className={q.answer ? 'ss-qa-item' : 'ss-qa-item is-pending'}>
                  <div className="ss-qa-item-top">
                    <strong>{q.question}</strong>
                    <Badge tone={q.answer ? 'success' : 'accent'}>
                      {q.answer
                        ? m.secretSanta.questions.answeredBadge
                        : m.secretSanta.questions.waitingYourReply}
                    </Badge>
                  </div>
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
                        className="primary"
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

        <section className="card">
          <div className="card-head">
            <div>
              <h2>
                {revealed && assignedTargetName
                  ? f(m.secretSanta.questions.askTitleNamed, { name: assignedTargetName })
                  : m.secretSanta.questions.askTitle}
              </h2>
              <p className="muted">
                {revealed && assignedTargetName
                  ? f(m.secretSanta.questions.askHelpNamed, { name: assignedTargetName })
                  : m.secretSanta.questions.askHelp}
              </p>
            </div>
            <Badge tone={questions.sent.length > 0 ? 'neutral' : 'neutral'}>
              {f(m.secretSanta.questions.sentCount, { n: String(questions.sent.length) })}
            </Badge>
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
                <Icon name="message" />{' '}
                {assignedTargetName
                  ? f(m.secretSanta.questions.askButtonNamed, { name: assignedTargetName })
                  : m.secretSanta.questions.askButton}
              </button>
            </form>
          )}

          {questions.sent.length === 0 ? (
            <p className="muted">{m.secretSanta.questions.sentEmpty}</p>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {questions.sent.map((q) => (
                <div key={q.id} className="ss-qa-item">
                  <div className="ss-qa-item-top">
                    <span>{q.question}</span>
                    <Badge tone={q.answer ? 'success' : 'warning'}>
                      {q.answer
                        ? m.secretSanta.questions.answeredBadge
                        : m.secretSanta.questions.waitingAnswer}
                    </Badge>
                  </div>
                  {q.answer && <div className="ss-qa-answer">{q.answer}</div>}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/**
 * Cartão enxuto de ativação do WhatsApp:
 * - Se o número já foi verificado antes (verificação global), ativa na hora sem abrir o WhatsApp.
 * - Caso contrário, abre o WhatsApp direto com a mensagem pronta ao bot (sem mostrar código na tela).
 * - Quando já ativo, vira uma barrinha discreta (ou some com `hideWhenActive`).
 */
export function WhatsappOptInCard({
  botEnabled,
  participant,
  onRequestOptIn,
  onRefresh,
  hideWhenActive = false,
}: {
  botEnabled: boolean;
  participant: MyParticipant;
  onRequestOptIn: (whatsappPhone?: string | null) => Promise<WhatsappOptIn>;
  onRefresh: () => void;
  hideWhenActive?: boolean;
}) {
  const { m } = useI18n();
  const action = useAction();
  const [phone, setPhone] = useState(participant.whatsappPhone ?? '');
  const [editingPhone, setEditingPhone] = useState(!participant.whatsappPhone);
  const [optIn, setOptIn] = useState<WhatsappOptIn | null>(null);
  const [autoVerified, setAutoVerified] = useState(false);

  useEffect(() => {
    setPhone(participant.whatsappPhone ?? '');
    if (participant.whatsappPhone) {
      setEditingPhone(false);
    }
  }, [participant.whatsappPhone]);

  if (!botEnabled && !participant.whatsappOptedIn) return null;

  if (participant.whatsappOptedIn) {
    if (hideWhenActive) return null;
    return (
      <div className="ss-status-strip is-active">
        <span className="ss-status-strip-main">
          <Badge tone="success">✓ {m.secretSanta.manage.whatsappActiveBadge}</Badge>
          {participant.whatsappPhone && <span className="muted">{participant.whatsappPhone}</span>}
        </span>
      </div>
    );
  }

  const handleStart = (e: FormEvent) => {
    e.preventDefault();
    setAutoVerified(false);
    void action.run(async () => {
      const res = await onRequestOptIn(phone.trim() || null);
      if (res.optedIn) {
        setAutoVerified(true);
        setOptIn(null);
        onRefresh();
        return;
      }
      setOptIn(res);
      if (res.whatsappUrl) {
        window.open(res.whatsappUrl, '_blank', 'noopener,noreferrer');
      }
    });
  };

  return (
    <section className="card ss-wa-card is-pending">
      <div className="card-head">
        <div>
          <span className="ss-wa-alert-pill">{m.secretSanta.guest.whatsappPendingAlertBadge}</span>
          <h2>{m.secretSanta.guest.whatsappCardTitle}</h2>
          <p className="ss-wa-help">{m.secretSanta.guest.whatsappCardHelp}</p>
        </div>
      </div>

      {autoVerified && <SuccessAlert>{m.secretSanta.guest.whatsappAutoVerified}</SuccessAlert>}

      {!optIn ? (
        <form className="ss-wa-form" onSubmit={handleStart} noValidate>
          {editingPhone ? (
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={m.secretSanta.fields.whatsappPhonePlaceholder}
              aria-label={m.secretSanta.fields.whatsappPhone}
            />
          ) : (
            <div className="ss-saved-phone-pill">
              <span className="ss-saved-phone-meta">
                <strong>{phone}</strong>
                <span className="ss-unconfirmed-tag">
                  · {m.secretSanta.guest.whatsappNumberUnconfirmed}
                </span>
              </span>
              <button type="button" className="ghost" onClick={() => setEditingPhone(true)}>
                {m.secretSanta.guest.whatsappEditPhone}
              </button>
            </div>
          )}
          <button type="submit" className="ss-wa-cta" disabled={action.busy}>
            <Icon name="share" /> {m.secretSanta.guest.whatsappOptInButton}
          </button>
        </form>
      ) : (
        <div className="panel-actions start" style={{ flexWrap: 'wrap' }}>
          {optIn.whatsappUrl && (
            <a
              className="button ss-wa-cta"
              href={optIn.whatsappUrl}
              target="_blank"
              rel="noreferrer"
            >
              <Icon name="share" /> {m.secretSanta.guest.whatsappOpenBotButton}
            </a>
          )}
          <button type="button" className="ss-wa-verify-btn" onClick={onRefresh}>
            {m.secretSanta.guest.whatsappCheckButton}
          </button>
        </div>
      )}

      <FormError error={action.error} />
    </section>
  );
}
