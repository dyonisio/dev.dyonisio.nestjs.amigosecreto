export const SECRET_SANTA_THEMES = ['havaianas', 'classic', 'chocolate', 'custom'] as const;
export type SecretSantaTheme = (typeof SECRET_SANTA_THEMES)[number];

export const SECRET_SANTA_STATUSES = ['open', 'drawn', 'finished'] as const;
export type SecretSantaStatus = (typeof SECRET_SANTA_STATUSES)[number];

export const CLAIM_STATUSES = ['unclaimed', 'pending', 'claimed'] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const GIFT_FIELD_KEYS = [
  'shoeSize',
  'style',
  'favoriteColors',
  'avoidColors',
  'clothingSize',
  'wishlist',
  'links',
  'notes',
] as const;
export type GiftFieldKey = (typeof GIFT_FIELD_KEYS)[number];

export interface GiftFieldConfig {
  key: GiftFieldKey;
  enabled: boolean;
  required: boolean;
}

/** Grupo familiar salvo dentro do sorteio: integrantes do mesmo grupo não se tiram entre si. */
export interface FamilyGroup {
  id: string;
  name: string;
  participantIds: string[];
}

export interface GiftPreferences {
  shoeSize?: string | null;
  style?: string | null;
  favoriteColors?: string | null;
  avoidColors?: string | null;
  clothingSize?: string | null;
  wishlist?: string | null;
  links?: string | null;
  notes?: string | null;
}

/** Presets de campos de presente por tema (ex.: Amigo Havaiana já exige a numeração). */
export const DEFAULT_GIFT_FIELDS: Record<SecretSantaTheme, GiftFieldConfig[]> = {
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
    { key: 'avoidColors', enabled: false, required: false },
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

export function defaultGiftFieldsForTheme(theme: SecretSantaTheme): GiftFieldConfig[] {
  return DEFAULT_GIFT_FIELDS[theme].map((field) => ({ ...field }));
}

/** Verifica se o participante preencheu todos os campos obrigatórios (ou algum campo habilitado). */
export function isGiftInfoComplete(
  preferences: GiftPreferences | null | undefined,
  fields: GiftFieldConfig[],
): boolean {
  if (!preferences) return false;
  const enabled = fields.filter((f) => f.enabled);
  const required = enabled.filter((f) => f.required);
  const hasValue = (key: GiftFieldKey) => {
    const val = preferences[key];
    return typeof val === 'string' && val.trim().length > 0;
  };
  if (required.length > 0) return required.every((f) => hasValue(f.key));
  return enabled.some((f) => hasValue(f.key));
}
