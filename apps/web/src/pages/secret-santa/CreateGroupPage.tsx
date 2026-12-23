import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { api } from '../../api/client';
import { useAuth } from '../../auth/AuthProvider';
import { Checkbox, Field, fieldError, FormError, PageHeader, Section } from '../../components/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { useAction } from '../../lib/hooks';
import type { GiftFieldConfig, SecretSantaTheme } from './SecretSantaShared';

const THEMES: SecretSantaTheme[] = ['havaianas', 'classic', 'chocolate', 'custom'];

const THEME_PRESETS: Record<SecretSantaTheme, GiftFieldConfig[]> = {
  havaianas: [
    { key: 'shoeSize', enabled: true, required: true },
    { key: 'style', enabled: true, required: false },
    { key: 'favoriteColors', enabled: true, required: false },
    { key: 'avoidColors', enabled: true, required: false },
    { key: 'notes', enabled: true, required: false },
  ],
  classic: [
    { key: 'wishlist', enabled: true, required: true },
    { key: 'clothingSize', enabled: true, required: false },
    { key: 'shoeSize', enabled: true, required: false },
    { key: 'links', enabled: true, required: false },
    { key: 'notes', enabled: true, required: false },
  ],
  chocolate: [
    { key: 'wishlist', enabled: true, required: true },
    { key: 'notes', enabled: true, required: false },
  ],
  custom: [
    { key: 'shoeSize', enabled: true, required: false },
    { key: 'clothingSize', enabled: true, required: false },
    { key: 'style', enabled: true, required: false },
    { key: 'favoriteColors', enabled: true, required: false },
    { key: 'avoidColors', enabled: true, required: false },
    { key: 'wishlist', enabled: true, required: false },
    { key: 'links', enabled: true, required: false },
    { key: 'notes', enabled: true, required: false },
  ],
};

function parseReaisToCents(raw: string): number | null {
  const clean = raw.replace(',', '.').trim();
  if (!clean) return null;
  const num = Number(clean);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
}

export function CreateGroupPage() {
  const { m } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const action = useAction();

  const initialThemeParam = new URLSearchParams(location.search).get('theme');
  const initialTheme: SecretSantaTheme =
    initialThemeParam && THEMES.includes(initialThemeParam as SecretSantaTheme)
      ? (initialThemeParam as SecretSantaTheme)
      : 'havaianas';

  const [theme, setTheme] = useState<SecretSantaTheme>(initialTheme);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [budgetMin, setBudgetMin] = useState('');
  const [budgetMax, setBudgetMax] = useState('');
  const [allowSelfJoin, setAllowSelfJoin] = useState(true);
  const [requireGiftInfo, setRequireGiftInfo] = useState(true);
  const [includeOwner, setIncludeOwner] = useState(true);
  const [ownerDisplayName, setOwnerDisplayName] = useState(user?.name ?? '');
  const [giftFields, setGiftFields] = useState<GiftFieldConfig[]>(
    THEME_PRESETS[initialTheme].map((f) => ({ ...f })),
  );

  const selectTheme = (next: SecretSantaTheme) => {
    setTheme(next);
    setGiftFields(THEME_PRESETS[next].map((f) => ({ ...f })));
  };

  const toggleField = (key: GiftFieldConfig['key'], prop: 'enabled' | 'required') => {
    setGiftFields((prev) =>
      prev.map((f) => {
        if (f.key !== key) return f;
        if (prop === 'enabled') {
          const enabled = !f.enabled;
          return { ...f, enabled, required: enabled ? f.required : false };
        }
        return { ...f, enabled: true, required: !f.required };
      }),
    );
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void action.run(async () => {
      const { data, error } = await api.POST('/api/v1/secret-santa/groups', {
        body: {
          name: name.trim(),
          description: description.trim() || null,
          theme,
          eventDate: eventDate ? new Date(eventDate).toISOString() : null,
          eventLocation: eventLocation.trim() || null,
          budgetMinCents: parseReaisToCents(budgetMin),
          budgetMaxCents: parseReaisToCents(budgetMax),
          allowSelfJoin,
          requireGiftInfo,
          giftFields,
          includeOwnerAsParticipant: includeOwner,
          ownerDisplayName:
            includeOwner && ownerDisplayName.trim() ? ownerDisplayName.trim() : undefined,
        },
      });
      if (error || !data) throw error;
      navigate(`/groups/${data.id}`);
    });
  };

  return (
    <>
      <PageHeader
        title={m.secretSanta.create.title}
        subtitle={m.secretSanta.create.subtitle}
        actions={
          <Link className="button ghost" to="/groups">
            {m.common.cancel}
          </Link>
        }
      />

      <form onSubmit={submit} noValidate>
        <Section title={m.secretSanta.create.themeLabel}>
          <div
            className="ss-theme-grid"
            role="radiogroup"
            aria-label={m.secretSanta.create.themeLabel}
          >
            {THEMES.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={theme === t}
                className={theme === t ? 'ss-theme-option selected' : 'ss-theme-option'}
                onClick={() => selectTheme(t)}
              >
                <strong>{m.secretSanta.themes[t]}</strong>
                <span>{m.secretSanta.themeHints[t]}</span>
              </button>
            ))}
          </div>

          <Field
            label={m.secretSanta.create.nameLabel}
            placeholder={m.secretSanta.create.namePlaceholder}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            error={fieldError(action.error, 'name')}
          />

          <div className="field">
            <label htmlFor="ss-desc">{m.secretSanta.create.descriptionLabel}</label>
            <textarea
              id="ss-desc"
              className="ss-textarea"
              placeholder={m.secretSanta.create.descriptionPlaceholder}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="ss-form-row">
            <Field
              label={m.secretSanta.create.eventDateLabel}
              type="datetime-local"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
            />
            <Field
              label={m.secretSanta.create.eventLocationLabel}
              placeholder={m.secretSanta.create.eventLocationPlaceholder}
              value={eventLocation}
              onChange={(e) => setEventLocation(e.target.value)}
            />
          </div>

          <div className="ss-form-row">
            <Field
              label={m.secretSanta.create.budgetMinLabel}
              type="number"
              min="0"
              step="0.01"
              value={budgetMin}
              onChange={(e) => setBudgetMin(e.target.value)}
              placeholder="40"
            />
            <Field
              label={m.secretSanta.create.budgetMaxLabel}
              type="number"
              min="0"
              step="0.01"
              value={budgetMax}
              onChange={(e) => setBudgetMax(e.target.value)}
              placeholder="80"
            />
          </div>
        </Section>

        <Section
          title={m.secretSanta.create.giftFieldsTitle}
          help={m.secretSanta.create.giftFieldsHelp}
        >
          <ul className="rows">
            {giftFields.map((field) => (
              <li key={field.key}>
                <Checkbox
                  label={m.secretSanta.fields[field.key]}
                  checked={field.enabled}
                  onChange={() => toggleField(field.key, 'enabled')}
                />
                {field.enabled && (
                  <Checkbox
                    label={m.secretSanta.create.requiredBadge}
                    checked={field.required}
                    onChange={() => toggleField(field.key, 'required')}
                  />
                )}
              </li>
            ))}
          </ul>

          <div style={{ display: 'grid', gap: 10, marginTop: 16 }}>
            <Checkbox
              label={m.secretSanta.create.allowSelfJoin}
              checked={allowSelfJoin}
              onChange={(e) => setAllowSelfJoin(e.target.checked)}
            />
            <Checkbox
              label={m.secretSanta.create.requireGiftInfo}
              checked={requireGiftInfo}
              onChange={(e) => setRequireGiftInfo(e.target.checked)}
            />
            <Checkbox
              label={m.secretSanta.create.includeOwner}
              checked={includeOwner}
              onChange={(e) => setIncludeOwner(e.target.checked)}
            />
            {includeOwner && (
              <Field
                label={m.secretSanta.create.ownerDisplayName}
                value={ownerDisplayName}
                onChange={(e) => setOwnerDisplayName(e.target.value)}
              />
            )}
          </div>

          <FormError error={action.error} />

          <div className="panel-actions start" style={{ marginTop: 18 }}>
            <button type="submit" disabled={action.busy || !name.trim()}>
              {m.secretSanta.create.submit}
            </button>
          </div>
        </Section>
      </form>
    </>
  );
}
