import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { i18nValidationMessage } from '../../i18n/i18n-validation';
import {
  GIFT_FIELD_KEYS,
  GiftFieldKey,
  SECRET_SANTA_THEMES,
  SecretSantaTheme,
} from '../secret-santa.types';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const trimToNull = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};
const trimLower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class GiftFieldConfigDto {
  @ApiProperty({ enum: GIFT_FIELD_KEYS })
  @IsIn(GIFT_FIELD_KEYS, { message: i18nValidationMessage() })
  key: GiftFieldKey;

  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsBoolean()
  required: boolean;
}

export class GiftPreferencesDto {
  @ApiPropertyOptional({ example: '39/40', maxLength: 30, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(30, { message: i18nValidationMessage() })
  shoeSize?: string | null;

  @ApiPropertyOptional({ example: 'Slim', maxLength: 80, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(80, { message: i18nValidationMessage() })
  style?: string | null;

  @ApiPropertyOptional({
    example: 'Preto, azul marinho',
    maxLength: 160,
    nullable: true,
    type: String,
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(160, { message: i18nValidationMessage() })
  favoriteColors?: string | null;

  @ApiPropertyOptional({ example: 'Neon, amarelo', maxLength: 160, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(160, { message: i18nValidationMessage() })
  avoidColors?: string | null;

  @ApiPropertyOptional({ example: 'M', maxLength: 30, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(30, { message: i18nValidationMessage() })
  clothingSize?: string | null;

  @ApiPropertyOptional({
    example: 'Havaianas Top ou livro de ficção',
    maxLength: 400,
    nullable: true,
    type: String,
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(400, { message: i18nValidationMessage() })
  wishlist?: string | null;

  @ApiPropertyOptional({
    example: 'https://loja.exemplo.com/item',
    maxLength: 400,
    nullable: true,
    type: String,
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(400, { message: i18nValidationMessage() })
  links?: string | null;

  @ApiPropertyOptional({
    example: 'Prefiro modelo liso sem estampa',
    maxLength: 500,
    nullable: true,
    type: String,
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(500, { message: i18nValidationMessage() })
  notes?: string | null;
}

export class CreateGroupDto {
  @ApiProperty({ example: 'Amigo Havaiana da Firma 2026', maxLength: 120 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120, { message: i18nValidationMessage() })
  name: string;

  @ApiPropertyOptional({ maxLength: 1000, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(1000, { message: i18nValidationMessage() })
  description?: string | null;

  @ApiPropertyOptional({ enum: SECRET_SANTA_THEMES, default: 'havaianas' })
  @IsOptional()
  @IsIn(SECRET_SANTA_THEMES, { message: i18nValidationMessage() })
  theme?: SecretSantaTheme;

  @ApiPropertyOptional({ example: '2026-12-24T22:00:00.000Z', nullable: true, type: String })
  @IsOptional()
  @IsDateString()
  eventDate?: string | null;

  @ApiPropertyOptional({ example: 'Casa da vó', maxLength: 200, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(200, { message: i18nValidationMessage() })
  eventLocation?: string | null;

  @ApiPropertyOptional({
    example: 4000,
    description: 'Minimum budget in cents',
    nullable: true,
    type: Number,
  })
  @IsOptional()
  @IsInt()
  @Min(0, { message: i18nValidationMessage() })
  @Max(100_000_000, { message: i18nValidationMessage() })
  budgetMinCents?: number | null;

  @ApiPropertyOptional({
    example: 8000,
    description: 'Maximum budget in cents',
    nullable: true,
    type: Number,
  })
  @IsOptional()
  @IsInt()
  @Min(0, { message: i18nValidationMessage() })
  @Max(100_000_000, { message: i18nValidationMessage() })
  budgetMaxCents?: number | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  allowSelfJoin?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  requireGiftInfo?: boolean;

  @ApiPropertyOptional({ type: [GiftFieldConfigDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => GiftFieldConfigDto)
  giftFields?: GiftFieldConfigDto[];

  @ApiPropertyOptional({
    default: true,
    description: 'Automatically add the organizer as a participant',
  })
  @IsOptional()
  @IsBoolean()
  includeOwnerAsParticipant?: boolean;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100, { message: i18nValidationMessage() })
  ownerDisplayName?: string;
}

export class UpdateGroupDto {
  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120, { message: i18nValidationMessage() })
  name?: string;

  @ApiPropertyOptional({ maxLength: 1000, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(1000, { message: i18nValidationMessage() })
  description?: string | null;

  @ApiPropertyOptional({ enum: SECRET_SANTA_THEMES })
  @IsOptional()
  @IsIn(SECRET_SANTA_THEMES, { message: i18nValidationMessage() })
  theme?: SecretSantaTheme;

  @ApiPropertyOptional({ enum: ['open', 'finished'] })
  @IsOptional()
  @IsIn(['open', 'finished'], { message: i18nValidationMessage() })
  status?: 'open' | 'finished';

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsDateString()
  eventDate?: string | null;

  @ApiPropertyOptional({ maxLength: 200, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(200, { message: i18nValidationMessage() })
  eventLocation?: string | null;

  @ApiPropertyOptional({ nullable: true, type: Number })
  @IsOptional()
  @IsInt()
  @Min(0, { message: i18nValidationMessage() })
  @Max(100_000_000, { message: i18nValidationMessage() })
  budgetMinCents?: number | null;

  @ApiPropertyOptional({ nullable: true, type: Number })
  @IsOptional()
  @IsInt()
  @Min(0, { message: i18nValidationMessage() })
  @Max(100_000_000, { message: i18nValidationMessage() })
  budgetMaxCents?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowSelfJoin?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requireGiftInfo?: boolean;

  @ApiPropertyOptional({ type: [GiftFieldConfigDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => GiftFieldConfigDto)
  giftFields?: GiftFieldConfigDto[];
}

export class AddParticipantDto {
  @ApiProperty({ example: 'Tio Carlos', maxLength: 100 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100, { message: i18nValidationMessage() })
  displayName: string;

  @ApiPropertyOptional({ example: 'Carlão', maxLength: 60, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(60, { message: i18nValidationMessage() })
  nickname?: string | null;

  @ApiPropertyOptional({ example: 'carlos@example.com', nullable: true, type: String })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const t = value.trim().toLowerCase();
    return t.length > 0 ? t : null;
  })
  @IsEmail()
  @MaxLength(255, { message: i18nValidationMessage() })
  contactEmail?: string | null;

  @ApiPropertyOptional({ example: '(15) 99999-9999', maxLength: 32, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(32, { message: i18nValidationMessage() })
  whatsappPhone?: string | null;

  @ApiPropertyOptional({ type: GiftPreferencesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => GiftPreferencesDto)
  giftPreferences?: GiftPreferencesDto;
}

export class AddParticipantsBatchDto {
  @ApiProperty({
    type: [AddParticipantDto],
    description: 'One or more participants to add manually',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => AddParticipantDto)
  participants: AddParticipantDto[];
}

export class UpdateParticipantDto {
  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100, { message: i18nValidationMessage() })
  displayName?: string;

  @ApiPropertyOptional({ maxLength: 60, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(60, { message: i18nValidationMessage() })
  nickname?: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const t = value.trim().toLowerCase();
    return t.length > 0 ? t : null;
  })
  @IsEmail()
  @MaxLength(255, { message: i18nValidationMessage() })
  contactEmail?: string | null;

  @ApiPropertyOptional({ example: '(15) 99999-9999', maxLength: 32, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(32, { message: i18nValidationMessage() })
  whatsappPhone?: string | null;

  @ApiPropertyOptional({ type: GiftPreferencesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => GiftPreferencesDto)
  giftPreferences?: GiftPreferencesDto;
}

export class CreateExclusionDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  participantId: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  excludedParticipantId: string;

  @ApiPropertyOptional({
    default: true,
    description: 'Block both directions (A cannot draw B and B cannot draw A)',
  })
  @IsOptional()
  @IsBoolean()
  bidirectional?: boolean;
}

export class SaveFamilyGroupDto {
  @ApiProperty({ example: 'Família Mateus', maxLength: 80 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80, { message: i18nValidationMessage() })
  name: string;

  @ApiProperty({
    type: [String],
    description:
      'Participant IDs belonging to this family group (members will not draw each other)',
  })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(50)
  @IsUUID(undefined, { each: true, message: i18nValidationMessage() })
  participantIds: string[];
}

export class DrawGroupDto {
  @ApiPropertyOptional({
    default: false,
    description: 'Proceed even if some participants have not filled in their gift info yet',
  })
  @IsOptional()
  @IsBoolean()
  force?: boolean;
}

export class UpdateMyPreferencesDto {
  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100, { message: i18nValidationMessage() })
  displayName?: string;

  @ApiPropertyOptional({ maxLength: 60, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(60, { message: i18nValidationMessage() })
  nickname?: string | null;

  @ApiPropertyOptional({ example: '(15) 99999-9999', maxLength: 32, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(32, { message: i18nValidationMessage() })
  whatsappPhone?: string | null;

  @ApiProperty({ type: GiftPreferencesDto })
  @ValidateNested()
  @Type(() => GiftPreferencesDto)
  giftPreferences: GiftPreferencesDto;
}

export class UpdateGiftStatusDto {
  @ApiProperty()
  @IsBoolean()
  giftBought: boolean;
}

export class CreateQuestionDto {
  @ApiProperty({ example: 'Você prefere Havaiana lisa ou estampada?', maxLength: 500 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500, { message: i18nValidationMessage() })
  question: string;
}

export class AnswerQuestionDto {
  @ApiProperty({ example: 'Prefiro lisa, de preferência azul marinho!', maxLength: 500 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500, { message: i18nValidationMessage() })
  answer: string;
}

export class ClaimParticipantDto {
  @ApiPropertyOptional({
    maxLength: 200,
    nullable: true,
    type: String,
    description: 'Short note to help the organizer confirm it is you',
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(200, { message: i18nValidationMessage() })
  note?: string | null;
}

export class GuestClaimParticipantDto extends ClaimParticipantDto {
  @ApiPropertyOptional({
    example: 'carlos@example.com',
    nullable: true,
    type: String,
    description: 'Optional email to receive notifications',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const t = value.trim().toLowerCase();
    return t.length > 0 ? t : null;
  })
  @IsEmail()
  @MaxLength(255, { message: i18nValidationMessage() })
  email?: string | null;

  @ApiPropertyOptional({ example: '(15) 99999-9999', maxLength: 32, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(32, { message: i18nValidationMessage() })
  whatsappPhone?: string | null;
}

export class JoinGroupDto {
  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100, { message: i18nValidationMessage() })
  displayName?: string;

  @ApiPropertyOptional({ maxLength: 60, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(60, { message: i18nValidationMessage() })
  nickname?: string | null;
}

export class GuestJoinGroupDto {
  @ApiProperty({ example: 'Prima Bia', maxLength: 100 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100, { message: i18nValidationMessage() })
  displayName: string;

  @ApiPropertyOptional({ maxLength: 60, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(60, { message: i18nValidationMessage() })
  nickname?: string | null;

  @ApiPropertyOptional({ example: 'bia@example.com', nullable: true, type: String })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const t = value.trim().toLowerCase();
    return t.length > 0 ? t : null;
  })
  @IsEmail()
  @MaxLength(255, { message: i18nValidationMessage() })
  email?: string | null;

  @ApiPropertyOptional({ example: '(15) 99999-9999', maxLength: 32, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(32, { message: i18nValidationMessage() })
  whatsappPhone?: string | null;
}

export class GuestPinDto {
  @ApiProperty({ example: '1234', description: '4 to 6 numeric digits' })
  @IsString()
  @Matches(/^\d{4,6}$/, { message: i18nValidationMessage('validation.pin') })
  pin: string;
}

export class GuestLinkEmailDto {
  @ApiProperty({ example: 'carlos@example.com' })
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(255, { message: i18nValidationMessage() })
  email: string;

  @ApiPropertyOptional({ example: '(15) 99999-9999', maxLength: 32, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(32, { message: i18nValidationMessage() })
  whatsappPhone?: string | null;

  @ApiPropertyOptional({
    default: true,
    description: 'Send a quick-access email with a button to save/link the account',
  })
  @IsOptional()
  @IsBoolean()
  sendEmail?: boolean;
}

export class RequestWhatsappOptInDto {
  @ApiPropertyOptional({ example: '(15) 99999-9999', maxLength: 32, nullable: true, type: String })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(32, { message: i18nValidationMessage() })
  whatsappPhone?: string | null;
}

export class NotifyWhatsappGroupDto {
  @ApiPropertyOptional({
    example: 'Pessoal, preencham o número da Havaiana até sexta!',
    maxLength: 400,
    nullable: true,
    type: String,
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(400, { message: i18nValidationMessage() })
  message?: string | null;
}

export class TestWhatsappMessageDto {
  @ApiProperty({ example: '(15) 99798-3946', maxLength: 32 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(32, { message: i18nValidationMessage() })
  whatsappPhone: string;

  @ApiPropertyOptional({
    example: 'Teste do bot Papelzin!',
    maxLength: 400,
    nullable: true,
    type: String,
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(400, { message: i18nValidationMessage() })
  message?: string | null;
}
