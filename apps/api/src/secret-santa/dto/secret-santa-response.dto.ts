import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { SecretSantaExclusion } from '../entities/secret-santa-exclusion.entity';
import type { SecretSantaGroup } from '../entities/secret-santa-group.entity';
import type { SecretSantaParticipant } from '../entities/secret-santa-participant.entity';
import type { SecretSantaQuestion } from '../entities/secret-santa-question.entity';
import {
  CLAIM_STATUSES,
  ClaimStatus,
  FamilyGroup,
  GIFT_FIELD_KEYS,
  GiftFieldConfig,
  GiftFieldKey,
  GiftPreferences,
  SECRET_SANTA_STATUSES,
  SECRET_SANTA_THEMES,
  SecretSantaStatus,
  SecretSantaTheme,
} from '../secret-santa.types';

export class GiftFieldConfigResponseDto {
  @ApiProperty({ enum: GIFT_FIELD_KEYS })
  key: GiftFieldKey;

  @ApiProperty()
  enabled: boolean;

  @ApiProperty()
  required: boolean;
}

export class GiftPreferencesResponseDto {
  @ApiPropertyOptional({ nullable: true, type: String })
  shoeSize: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  style: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  favoriteColors: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  avoidColors: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  clothingSize: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  wishlist: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  links: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  notes: string | null;

  static from(prefs: GiftPreferences | null | undefined): GiftPreferencesResponseDto {
    return {
      shoeSize: prefs?.shoeSize ?? null,
      style: prefs?.style ?? null,
      favoriteColors: prefs?.favoriteColors ?? null,
      avoidColors: prefs?.avoidColors ?? null,
      clothingSize: prefs?.clothingSize ?? null,
      wishlist: prefs?.wishlist ?? null,
      links: prefs?.links ?? null,
      notes: prefs?.notes ?? null,
    };
  }
}

export class AssignedTargetDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  displayName: string;

  @ApiProperty({ nullable: true, type: String })
  nickname: string | null;

  @ApiProperty({ type: GiftPreferencesResponseDto })
  giftPreferences: GiftPreferencesResponseDto;

  @ApiProperty()
  giftInfoCompleted: boolean;

  static from(p: SecretSantaParticipant): AssignedTargetDto {
    return {
      id: p.id,
      displayName: p.displayName,
      nickname: p.nickname,
      giftPreferences: GiftPreferencesResponseDto.from(p.giftPreferences),
      giftInfoCompleted: p.giftInfoCompleted,
    };
  }
}

export class ParticipantSummaryDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  displayName: string;

  @ApiProperty({ nullable: true, type: String })
  nickname: string | null;

  @ApiProperty({ enum: CLAIM_STATUSES })
  claimStatus: ClaimStatus;

  @ApiProperty()
  hasAccount: boolean;

  @ApiProperty()
  hasEmail: boolean;

  @ApiProperty()
  hasPin: boolean;

  @ApiProperty()
  giftInfoCompleted: boolean;

  @ApiProperty()
  revealed: boolean;

  @ApiProperty()
  isMe: boolean;

  @ApiProperty({ nullable: true, type: String, description: 'Visible only to group organizer' })
  contactEmail: string | null;

  @ApiProperty({ nullable: true, type: String, description: 'Visible only to group organizer' })
  whatsappPhone: string | null;

  @ApiProperty({
    description: 'True when this participant confirmed WhatsApp notifications via the bot',
  })
  whatsappOptedIn: boolean;

  @ApiProperty({ nullable: true, type: Date })
  whatsappOptInAt: Date | null;

  @ApiProperty({
    description:
      'True when the draw result WhatsApp message was successfully delivered (visible only to organizer)',
  })
  drawWhatsappSent: boolean;

  @ApiProperty({
    nullable: true,
    type: Date,
    description: 'Delivery timestamp for the draw WhatsApp message (visible only to organizer)',
  })
  drawWhatsappSentAt: Date | null;

  @ApiProperty({ nullable: true, type: String, description: 'Visible only to group organizer' })
  pendingClaimNote: string | null;

  @ApiProperty({ nullable: true, type: String, description: 'Visible only to group organizer' })
  pendingClaimEmail: string | null;

  @ApiProperty({
    nullable: true,
    type: GiftPreferencesResponseDto,
    description: 'Visible only to group organizer to help fill manual participants',
  })
  giftPreferences: GiftPreferencesResponseDto | null;

  @ApiProperty()
  createdAt: Date;

  static from(
    p: SecretSantaParticipant,
    options: { isOwner: boolean; currentUserId?: string | null },
  ): ParticipantSummaryDto {
    const isMe = Boolean(options.currentUserId && p.userId === options.currentUserId);
    return {
      id: p.id,
      displayName: p.displayName,
      nickname: p.nickname,
      claimStatus: p.claimStatus,
      hasAccount: Boolean(p.userId),
      hasEmail: Boolean(p.contactEmail || p.userId),
      hasPin: Boolean(p.pinHash),
      giftInfoCompleted: p.giftInfoCompleted,
      revealed: Boolean(p.revealedAt),
      isMe,
      contactEmail: options.isOwner ? p.contactEmail : null,
      whatsappPhone: options.isOwner ? p.whatsappPhone : null,
      whatsappOptedIn: Boolean(p.whatsappOptInAt && p.whatsappChatId),
      whatsappOptInAt: p.whatsappOptInAt,
      drawWhatsappSent: options.isOwner ? Boolean(p.drawWhatsappSentAt) : false,
      drawWhatsappSentAt: options.isOwner ? p.drawWhatsappSentAt : null,
      pendingClaimNote: options.isOwner ? p.pendingClaimNote : null,
      pendingClaimEmail: options.isOwner ? p.pendingClaimEmail : null,
      giftPreferences: options.isOwner ? GiftPreferencesResponseDto.from(p.giftPreferences) : null,
      createdAt: p.createdAt,
    };
  }
}

export class MyParticipantDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  displayName: string;

  @ApiProperty({ nullable: true, type: String })
  nickname: string | null;

  @ApiProperty({ nullable: true, type: String })
  contactEmail: string | null;

  @ApiProperty({ nullable: true, type: String })
  whatsappPhone: string | null;

  @ApiProperty()
  whatsappOptedIn: boolean;

  @ApiProperty({ nullable: true, type: Date })
  whatsappOptInAt: Date | null;

  @ApiProperty({ nullable: true, type: String })
  whatsappOptInCode: string | null;

  @ApiProperty({ enum: CLAIM_STATUSES })
  claimStatus: ClaimStatus;

  @ApiProperty()
  hasAccount: boolean;

  @ApiProperty()
  hasPin: boolean;

  @ApiProperty({ type: GiftPreferencesResponseDto })
  giftPreferences: GiftPreferencesResponseDto;

  @ApiProperty()
  giftInfoCompleted: boolean;

  @ApiProperty()
  revealed: boolean;

  @ApiProperty({ nullable: true, type: Date })
  revealedAt: Date | null;

  @ApiProperty()
  giftBought: boolean;

  @ApiProperty({
    nullable: true,
    type: AssignedTargetDto,
    description: 'Populated only after the group is drawn AND this participant clicks reveal',
  })
  assignedTo: AssignedTargetDto | null;

  static from(
    p: SecretSantaParticipant,
    assignedTo: SecretSantaParticipant | null,
  ): MyParticipantDto {
    return {
      id: p.id,
      displayName: p.displayName,
      nickname: p.nickname,
      contactEmail: p.contactEmail,
      whatsappPhone: p.whatsappPhone,
      whatsappOptedIn: Boolean(p.whatsappOptInAt && p.whatsappChatId),
      whatsappOptInAt: p.whatsappOptInAt,
      whatsappOptInCode: p.whatsappOptInCode,
      claimStatus: p.claimStatus,
      hasAccount: Boolean(p.userId),
      hasPin: Boolean(p.pinHash),
      giftPreferences: GiftPreferencesResponseDto.from(p.giftPreferences),
      giftInfoCompleted: p.giftInfoCompleted,
      revealed: Boolean(p.revealedAt),
      revealedAt: p.revealedAt,
      giftBought: p.giftBought,
      assignedTo: p.revealedAt && assignedTo ? AssignedTargetDto.from(assignedTo) : null,
    };
  }
}

export class ExclusionDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  participantId: string;

  @ApiProperty()
  participantName: string;

  @ApiProperty()
  excludedParticipantId: string;

  @ApiProperty()
  excludedParticipantName: string;

  static from(e: SecretSantaExclusion, names: Map<string, string>): ExclusionDto {
    return {
      id: e.id,
      participantId: e.participantId,
      participantName: names.get(e.participantId) ?? '—',
      excludedParticipantId: e.excludedParticipantId,
      excludedParticipantName: names.get(e.excludedParticipantId) ?? '—',
    };
  }
}

export class FamilyGroupMemberDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  displayName: string;
}

export class FamilyGroupDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ type: [String] })
  participantIds: string[];

  @ApiProperty({ type: [FamilyGroupMemberDto] })
  members: FamilyGroupMemberDto[];

  static from(family: FamilyGroup, names: Map<string, string>): FamilyGroupDto {
    const validIds = family.participantIds.filter((id) => names.has(id));
    return {
      id: family.id,
      name: family.name,
      participantIds: validIds,
      members: validIds.map((id) => ({ id, displayName: names.get(id) ?? '—' })),
    };
  }
}

export class GroupSummaryDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ enum: SECRET_SANTA_THEMES })
  theme: SecretSantaTheme;

  @ApiProperty({ enum: SECRET_SANTA_STATUSES })
  status: SecretSantaStatus;

  @ApiProperty({ nullable: true, type: Date })
  eventDate: Date | null;

  @ApiProperty({ nullable: true, type: String })
  eventLocation: string | null;

  @ApiProperty({ nullable: true, type: Number })
  budgetMinCents: number | null;

  @ApiProperty({ nullable: true, type: Number })
  budgetMaxCents: number | null;

  @ApiProperty()
  isOwner: boolean;

  @ApiProperty()
  participantCount: number;

  @ApiProperty()
  claimedCount: number;

  @ApiProperty()
  pendingClaimCount: number;

  @ApiProperty()
  giftInfoCompletedCount: number;

  @ApiProperty()
  revealedCount: number;

  @ApiProperty({ nullable: true, type: String })
  myParticipantId: string | null;

  @ApiProperty()
  myRevealed: boolean;

  @ApiProperty()
  createdAt: Date;

  static from(
    g: SecretSantaGroup,
    participants: SecretSantaParticipant[],
    currentUserId: string,
  ): GroupSummaryDto {
    const mine = participants.find((p) => p.userId === currentUserId) ?? null;
    return {
      id: g.id,
      name: g.name,
      theme: g.theme,
      status: g.status,
      eventDate: g.eventDate,
      eventLocation: g.eventLocation,
      budgetMinCents: g.budgetMinCents,
      budgetMaxCents: g.budgetMaxCents,
      isOwner: g.ownerId === currentUserId,
      participantCount: participants.length,
      claimedCount: participants.filter((p) => p.claimStatus === 'claimed').length,
      pendingClaimCount: participants.filter((p) => p.claimStatus === 'pending').length,
      giftInfoCompletedCount: participants.filter((p) => p.giftInfoCompleted).length,
      revealedCount: participants.filter((p) => Boolean(p.revealedAt)).length,
      myParticipantId: mine?.id ?? null,
      myRevealed: Boolean(mine?.revealedAt),
      createdAt: g.createdAt,
    };
  }
}

export class DrawAuditDto {
  @ApiProperty({ description: 'True when every integrity check passes with zero issues' })
  valid: boolean;

  @ApiProperty()
  totalParticipants: number;

  @ApiProperty()
  assignedCount: number;

  @ApiProperty()
  uniqueReceiversCount: number;

  @ApiProperty()
  duplicateReceiversCount: number;

  @ApiProperty()
  unassignedCount: number;

  @ApiProperty()
  selfDrawsCount: number;

  @ApiProperty()
  ruleViolationsCount: number;
}

export class GroupDetailDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ nullable: true, type: String })
  description: string | null;

  @ApiProperty({ enum: SECRET_SANTA_THEMES })
  theme: SecretSantaTheme;

  @ApiProperty({ enum: SECRET_SANTA_STATUSES })
  status: SecretSantaStatus;

  @ApiProperty({ nullable: true, type: Date })
  eventDate: Date | null;

  @ApiProperty({ nullable: true, type: String })
  eventLocation: string | null;

  @ApiProperty({ nullable: true, type: Number })
  budgetMinCents: number | null;

  @ApiProperty({ nullable: true, type: Number })
  budgetMaxCents: number | null;

  @ApiProperty()
  inviteCode: string;

  @ApiProperty()
  inviteUrl: string;

  @ApiProperty()
  allowSelfJoin: boolean;

  @ApiProperty()
  requireGiftInfo: boolean;

  @ApiProperty({ type: [GiftFieldConfigResponseDto] })
  giftFields: GiftFieldConfig[];

  @ApiProperty({ nullable: true, type: Date })
  drawnAt: Date | null;

  @ApiProperty()
  isOwner: boolean;

  @ApiProperty()
  giftBoughtCount: number;

  @ApiProperty({ type: [ParticipantSummaryDto] })
  participants: ParticipantSummaryDto[];

  @ApiProperty({ type: [ExclusionDto] })
  exclusions: ExclusionDto[];

  @ApiProperty({ type: [FamilyGroupDto] })
  familyGroups: FamilyGroupDto[];

  @ApiProperty({ nullable: true, type: MyParticipantDto })
  myParticipant: MyParticipantDto | null;

  @ApiProperty({
    nullable: true,
    type: DrawAuditDto,
    description: 'Spoiler-free integrity audit of the current draw (populated when drawn/finished)',
  })
  drawAudit: DrawAuditDto | null;

  @ApiProperty({ description: 'True when the WAHA WhatsApp bot is configured and available' })
  whatsappBotEnabled: boolean;

  @ApiProperty({ nullable: true, type: String })
  whatsappBotPhone: string | null;

  @ApiProperty()
  createdAt: Date;
}

export class ParticipantInviteLinkDto {
  @ApiProperty()
  participantId: string;

  @ApiProperty()
  displayName: string;

  @ApiProperty({
    nullable: true,
    type: String,
    description: 'Null when participant already linked an account',
  })
  url: string | null;

  @ApiProperty({ nullable: true, type: String })
  token: string | null;

  @ApiProperty()
  hasAccount: boolean;

  @ApiProperty()
  hasPin: boolean;
}

export class PublicUnclaimedParticipantDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  displayName: string;

  @ApiProperty({ nullable: true, type: String })
  nickname: string | null;
}

export class PublicInviteGroupDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ nullable: true, type: String })
  description: string | null;

  @ApiProperty({ enum: SECRET_SANTA_THEMES })
  theme: SecretSantaTheme;

  @ApiProperty({ enum: SECRET_SANTA_STATUSES })
  status: SecretSantaStatus;

  @ApiProperty({ nullable: true, type: Date })
  eventDate: Date | null;

  @ApiProperty({ nullable: true, type: String })
  eventLocation: string | null;

  @ApiProperty({ nullable: true, type: Number })
  budgetMinCents: number | null;

  @ApiProperty({ nullable: true, type: Number })
  budgetMaxCents: number | null;

  @ApiProperty()
  allowSelfJoin: boolean;

  @ApiProperty({ type: [GiftFieldConfigResponseDto] })
  giftFields: GiftFieldConfig[];

  @ApiProperty({ type: [PublicUnclaimedParticipantDto] })
  unclaimedParticipants: PublicUnclaimedParticipantDto[];

  @ApiProperty({ type: [PublicUnclaimedParticipantDto] })
  claimedParticipants: PublicUnclaimedParticipantDto[];

  @ApiProperty()
  totalParticipants: number;
}

export class ClaimResultDto {
  @ApiProperty()
  participantId: string;

  @ApiProperty()
  groupId: string;

  @ApiProperty({ enum: ['claimed', 'pending'] })
  status: 'claimed' | 'pending';

  @ApiProperty({
    nullable: true,
    type: String,
    description: 'Returned for guest claims/joins so the browser can open /p/:token',
  })
  guestToken: string | null;
}

export class GuestGroupInfoDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ nullable: true, type: String })
  description: string | null;

  @ApiProperty({ enum: SECRET_SANTA_THEMES })
  theme: SecretSantaTheme;

  @ApiProperty({ enum: SECRET_SANTA_STATUSES })
  status: SecretSantaStatus;

  @ApiProperty({ nullable: true, type: Date })
  eventDate: Date | null;

  @ApiProperty({ nullable: true, type: String })
  eventLocation: string | null;

  @ApiProperty({ nullable: true, type: Number })
  budgetMinCents: number | null;

  @ApiProperty({ nullable: true, type: Number })
  budgetMaxCents: number | null;

  @ApiProperty({ type: [GiftFieldConfigResponseDto] })
  giftFields: GiftFieldConfig[];

  @ApiProperty()
  participantCount: number;

  @ApiProperty()
  whatsappBotEnabled: boolean;

  @ApiProperty({ nullable: true, type: String })
  whatsappBotPhone: string | null;
}

export class GuestPortalDto {
  @ApiProperty()
  requiresPin: boolean;

  @ApiProperty()
  unlocked: boolean;

  @ApiProperty({ enum: CLAIM_STATUSES })
  claimStatus: ClaimStatus;

  @ApiProperty({ description: 'True when the participant has not linked an account yet' })
  shouldPromptEmailLink: boolean;

  @ApiProperty({ type: GuestGroupInfoDto })
  group: GuestGroupInfoDto;

  @ApiProperty({ nullable: true, type: MyParticipantDto })
  participant: MyParticipantDto | null;
}

export class GuestPinSessionDto {
  @ApiProperty({ description: 'Short-lived token to send in the X-Guest-Pin-Token header' })
  pinSessionToken: string;
}

export class GuestLinkEmailResultDto {
  @ApiProperty()
  email: string;

  @ApiProperty()
  emailSent: boolean;

  @ApiProperty({ description: 'Whether an account already exists with this email' })
  accountExists: boolean;
}

export class SecretSantaQuestionDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ enum: ['sent', 'received'] })
  direction: 'sent' | 'received';

  @ApiProperty()
  question: string;

  @ApiProperty({ nullable: true, type: String })
  answer: string | null;

  @ApiProperty({ nullable: true, type: Date })
  answeredAt: Date | null;

  @ApiProperty()
  createdAt: Date;

  static from(q: SecretSantaQuestion, direction: 'sent' | 'received'): SecretSantaQuestionDto {
    return {
      id: q.id,
      direction,
      question: q.question,
      answer: q.answer,
      answeredAt: q.answeredAt,
      createdAt: q.createdAt,
    };
  }
}

export class QuestionsListDto {
  @ApiProperty({ type: [SecretSantaQuestionDto] })
  sent: SecretSantaQuestionDto[];

  @ApiProperty({ type: [SecretSantaQuestionDto] })
  received: SecretSantaQuestionDto[];
}

export class WhatsappOptInDto {
  @ApiProperty()
  enabled: boolean;

  @ApiProperty()
  optedIn: boolean;

  @ApiProperty({ nullable: true, type: Date })
  optedInAt: Date | null;

  @ApiProperty({ nullable: true, type: String })
  whatsappPhone: string | null;

  @ApiProperty()
  code: string;

  @ApiProperty({ nullable: true, type: String })
  botPhone: string | null;

  @ApiProperty({ nullable: true, type: String })
  whatsappUrl: string | null;

  @ApiProperty()
  messageText: string;
}

export class WhatsappNotifyResultDto {
  @ApiProperty({ description: 'Messages sent immediately (single-recipient delivery).' })
  sent: number;

  @ApiProperty({
    description: 'Messages queued in the anti-ban batch queue (20–60s spacing between each).',
  })
  queued: number;

  @ApiProperty({ description: 'Participants without WhatsApp opt-in or that failed to enqueue.' })
  skipped: number;
}

export class WahaWebhookAckDto {
  @ApiProperty()
  matched: boolean;

  @ApiProperty({ nullable: true, type: String })
  participantId: string | null;
}

export class TestWhatsappResultDto {
  @ApiProperty()
  sent: boolean;

  @ApiProperty()
  chatId: string;
}
