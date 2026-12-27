import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { AuditAction } from '../audit/audit-action.enum';
import { AuditService } from '../audit/audit.service';
import { deriveSecret } from '../common/crypto/derive-secret';
import { EncryptionService } from '../common/crypto/encryption.service';
import { hashPassword, verifyPassword } from '../common/crypto/password-hash';
import { i18nKey } from '../i18n/translations';
import { MailService } from '../mail/mail.service';
import { User } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { auditSecretSantaDraw, solveSecretSantaDraw } from './draw-engine';
import {
  AddParticipantDto,
  AnswerQuestionDto,
  CreateExclusionDto,
  CreateGroupDto,
  CreateQuestionDto,
  DrawGroupDto,
  GuestClaimParticipantDto,
  GuestJoinGroupDto,
  GuestLinkEmailDto,
  JoinGroupDto,
  NotifyWhatsappGroupDto,
  RequestWhatsappOptInDto,
  SaveFamilyGroupDto,
  TestWhatsappMessageDto,
  UpdateGiftStatusDto,
  UpdateGroupDto,
  UpdateMyPreferencesDto,
  UpdateParticipantDto,
} from './dto/secret-santa.dto';
import {
  ClaimResultDto,
  ExclusionDto,
  FamilyGroupDto,
  GroupDetailDto,
  GroupSummaryDto,
  GuestLinkEmailResultDto,
  GuestPinSessionDto,
  GuestPortalDto,
  MyParticipantDto,
  ParticipantInviteLinkDto,
  ParticipantSummaryDto,
  PublicInviteGroupDto,
  QuestionsListDto,
  SecretSantaQuestionDto,
  TestWhatsappResultDto,
  WahaWebhookAckDto,
  WhatsappNotifyResultDto,
  WhatsappOptInDto,
} from './dto/secret-santa-response.dto';
import { SecretSantaExclusion } from './entities/secret-santa-exclusion.entity';
import { SecretSantaGroup } from './entities/secret-santa-group.entity';
import { SecretSantaParticipant } from './entities/secret-santa-participant.entity';
import { SecretSantaQuestion } from './entities/secret-santa-question.entity';
import { SecretSantaWhatsappContact } from './entities/secret-santa-whatsapp-contact.entity';
import {
  defaultGiftFieldsForTheme,
  FamilyGroup,
  GiftPreferences,
  isGiftInfoComplete,
} from './secret-santa.types';
import { WahaService } from './waha.service';
import {
  canonicalPhoneKey,
  extractDigitsPhone,
  extractSenderPhoneFromWahaPayload,
} from './whatsapp/phone-normalizer';
import { buildDrawnWhatsappMessage } from './whatsapp/whatsapp-messages';
import type { WhatsappMessageItem } from './whatsapp/whatsapp-queue';

interface GuestPinPayload {
  sub: string;
  purpose: 'secret-santa-pin';
}

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

@Injectable()
export class SecretSantaService {
  private readonly logger = new Logger(SecretSantaService.name);

  constructor(
    @InjectRepository(SecretSantaGroup)
    private readonly groups: Repository<SecretSantaGroup>,
    @InjectRepository(SecretSantaParticipant)
    private readonly participants: Repository<SecretSantaParticipant>,
    @InjectRepository(SecretSantaExclusion)
    private readonly exclusions: Repository<SecretSantaExclusion>,
    @InjectRepository(SecretSantaQuestion)
    private readonly questions: Repository<SecretSantaQuestion>,
    @InjectRepository(SecretSantaWhatsappContact)
    private readonly whatsappContacts: Repository<SecretSantaWhatsappContact>,
    private readonly dataSource: DataSource,
    private readonly users: UsersService,
    private readonly encryption: EncryptionService,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
    private readonly waha: WahaService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  // ==================== GRUPOS (AUTENTICADO) ====================

  async listGroups(userId: string): Promise<GroupSummaryDto[]> {
    const owned = await this.groups.find({ where: { ownerId: userId } });
    const memberships = await this.participants.find({ where: { userId } });
    const memberGroupIds = memberships.map((m) => m.groupId);
    const allIds = [...new Set([...owned.map((g) => g.id), ...memberGroupIds])];
    if (allIds.length === 0) return [];

    const allGroups = await this.groups.find({
      where: { id: In(allIds) },
      order: { createdAt: 'DESC' },
    });
    const allParticipants = await this.participants.find({
      where: { groupId: In(allIds) },
    });

    const byGroup = new Map<string, SecretSantaParticipant[]>();
    for (const p of allParticipants) {
      const list = byGroup.get(p.groupId) ?? [];
      list.push(p);
      byGroup.set(p.groupId, list);
    }

    return allGroups.map((g) => GroupSummaryDto.from(g, byGroup.get(g.id) ?? [], userId));
  }

  async createGroup(user: User, dto: CreateGroupDto): Promise<GroupDetailDto> {
    this.validateBudget(dto.budgetMinCents, dto.budgetMaxCents);

    const theme = dto.theme ?? 'havaianas';
    const giftFields = dto.giftFields?.length ? dto.giftFields : defaultGiftFieldsForTheme(theme);
    const inviteCode = randomBytes(8).toString('base64url');

    const group = await this.groups.save(
      this.groups.create({
        ownerId: user.id,
        name: dto.name,
        description: dto.description ?? null,
        theme,
        status: 'open',
        eventDate: dto.eventDate ? new Date(dto.eventDate) : null,
        eventLocation: dto.eventLocation ?? null,
        budgetMinCents: dto.budgetMinCents ?? null,
        budgetMaxCents: dto.budgetMaxCents ?? null,
        inviteCode,
        allowSelfJoin: dto.allowSelfJoin ?? true,
        requireGiftInfo: dto.requireGiftInfo ?? true,
        giftFields,
        familyGroups: [],
        drawnAt: null,
      }),
    );

    if (dto.includeOwnerAsParticipant !== false) {
      await this.participants.save(
        this.participants.create({
          groupId: group.id,
          userId: user.id,
          displayName: dto.ownerDisplayName ?? user.name,
          nickname: null,
          contactEmail: user.email,
          claimStatus: 'claimed',
          giftPreferences: null,
          giftInfoCompleted: false,
        }),
      );
    }

    await this.audit.record(AuditAction.SECRET_SANTA_GROUP_CREATED, {
      actorId: user.id,
      target: { type: 'secret_santa_group', id: group.id },
      metadata: { theme: group.theme },
    });

    return this.getGroupDetail(group.id, user.id);
  }

  async getGroupDetail(groupId: string, userId: string): Promise<GroupDetailDto> {
    const group = await this.findGroupOrThrow(groupId);
    const participants = await this.participants.find({
      where: { groupId },
      order: { createdAt: 'ASC' },
    });
    const isOwner = group.ownerId === userId;
    const mine = participants.find((p) => p.userId === userId) ?? null;

    if (!isOwner && !mine) {
      throw new ForbiddenException(i18nKey('secretSanta.notMember'));
    }

    const allExclusions =
      isOwner || group.status !== 'open'
        ? await this.exclusions.find({ where: { groupId }, order: { createdAt: 'ASC' } })
        : [];
    const exclusions = isOwner ? allExclusions : [];
    const names = new Map(participants.map((p) => [p.id, p.displayName]));
    const byId = new Map(participants.map((p) => [p.id, p]));
    const assignedTo = mine?.assignedToId ? (byId.get(mine.assignedToId) ?? null) : null;
    const drawAudit =
      group.status !== 'open'
        ? auditSecretSantaDraw(participants, allExclusions, group.familyGroups ?? [])
        : null;

    return {
      id: group.id,
      name: group.name,
      description: group.description,
      theme: group.theme,
      status: group.status,
      eventDate: group.eventDate,
      eventLocation: group.eventLocation,
      budgetMinCents: group.budgetMinCents,
      budgetMaxCents: group.budgetMaxCents,
      inviteCode: group.inviteCode,
      inviteUrl: `${this.frontendUrl}/c/${group.inviteCode}`,
      allowSelfJoin: group.allowSelfJoin,
      requireGiftInfo: group.requireGiftInfo,
      giftFields: group.giftFields,
      drawnAt: group.drawnAt,
      isOwner,
      giftBoughtCount: participants.filter((p) => p.giftBought).length,
      participants: participants.map((p) =>
        ParticipantSummaryDto.from(p, { isOwner, currentUserId: userId }),
      ),
      exclusions: exclusions.map((e) => ExclusionDto.from(e, names)),
      familyGroups: isOwner
        ? (group.familyGroups ?? []).map((f) => FamilyGroupDto.from(f, names))
        : [],
      myParticipant: mine ? MyParticipantDto.from(mine, assignedTo) : null,
      drawAudit,
      whatsappBotEnabled: this.waha.isEnabled() && Boolean(this.waha.botPhone),
      whatsappBotPhone: this.waha.botPhone,
      createdAt: group.createdAt,
    };
  }

  async updateGroup(groupId: string, userId: string, dto: UpdateGroupDto): Promise<GroupDetailDto> {
    const group = await this.requireOwner(groupId, userId);

    const nextMin = dto.budgetMinCents !== undefined ? dto.budgetMinCents : group.budgetMinCents;
    const nextMax = dto.budgetMaxCents !== undefined ? dto.budgetMaxCents : group.budgetMaxCents;
    this.validateBudget(nextMin, nextMax);

    if (dto.name !== undefined) group.name = dto.name;
    if (dto.description !== undefined) group.description = dto.description;
    if (dto.theme !== undefined) {
      group.theme = dto.theme;
      if (dto.giftFields === undefined) {
        group.giftFields = defaultGiftFieldsForTheme(dto.theme);
      }
    }
    if (dto.giftFields !== undefined) group.giftFields = dto.giftFields;
    if (dto.eventDate !== undefined) {
      group.eventDate = dto.eventDate ? new Date(dto.eventDate) : null;
    }
    if (dto.eventLocation !== undefined) group.eventLocation = dto.eventLocation;
    if (dto.budgetMinCents !== undefined) group.budgetMinCents = dto.budgetMinCents;
    if (dto.budgetMaxCents !== undefined) group.budgetMaxCents = dto.budgetMaxCents;
    if (dto.allowSelfJoin !== undefined) group.allowSelfJoin = dto.allowSelfJoin;
    if (dto.requireGiftInfo !== undefined) group.requireGiftInfo = dto.requireGiftInfo;
    if (dto.status !== undefined) {
      if (dto.status === 'finished' && group.status === 'open') {
        throw new BadRequestException(i18nKey('secretSanta.groupNotDrawn'));
      }
      if (dto.status === 'open' && group.status !== 'open') {
        await this.resetDrawState(group.id);
        group.drawnAt = null;
      }
      group.status = dto.status;
    }

    await this.groups.save(group);

    // Recalcula completude dos presentes se os campos mudaram
    if (dto.giftFields !== undefined || dto.theme !== undefined) {
      const list = await this.participants.find({ where: { groupId } });
      for (const p of list) {
        p.giftInfoCompleted = isGiftInfoComplete(p.giftPreferences, group.giftFields);
      }
      if (list.length > 0) await this.participants.save(list);
    }

    return this.getGroupDetail(groupId, userId);
  }

  /**
   * Duplica um grupo (nomes, preferências, famílias e restrições) para testar o sorteio
   * ou reutilizar no próximo ano, sem copiar resultados nem perguntas anônimas.
   */
  async duplicateGroup(groupId: string, user: User): Promise<GroupDetailDto> {
    const source = await this.requireOwner(groupId, user.id);
    const [sourceParticipants, sourceExclusions] = await Promise.all([
      this.participants.find({ where: { groupId: source.id }, order: { createdAt: 'ASC' } }),
      this.exclusions.find({ where: { groupId: source.id }, order: { createdAt: 'ASC' } }),
    ]);

    const suffix = ' (cópia)';
    const baseName =
      source.name.length + suffix.length > 120
        ? source.name.slice(0, 120 - suffix.length).trimEnd()
        : source.name;
    const copyName = `${baseName}${suffix}`;

    const newGroup = await this.groups.save(
      this.groups.create({
        ownerId: user.id,
        name: copyName,
        description: source.description,
        theme: source.theme,
        status: 'open',
        eventDate: source.eventDate,
        eventLocation: source.eventLocation,
        budgetMinCents: source.budgetMinCents,
        budgetMaxCents: source.budgetMaxCents,
        inviteCode: randomBytes(8).toString('base64url'),
        allowSelfJoin: source.allowSelfJoin,
        requireGiftInfo: source.requireGiftInfo,
        giftFields: source.giftFields.map((f) => ({ ...f })),
        familyGroups: [],
        drawnAt: null,
      }),
    );

    const idMap = new Map<string, string>();
    const clonedParticipants: SecretSantaParticipant[] = [];
    for (const p of sourceParticipants) {
      const isOrganizerSelf = p.userId === user.id;
      const rawToken = isOrganizerSelf ? null : randomBytes(24).toString('base64url');
      const cloned = this.participants.create({
        groupId: newGroup.id,
        userId: isOrganizerSelf ? user.id : null,
        displayName: p.displayName,
        nickname: p.nickname,
        contactEmail: isOrganizerSelf ? user.email : p.contactEmail,
        whatsappPhone: p.whatsappPhone,
        claimStatus: isOrganizerSelf ? 'claimed' : 'unclaimed',
        accessTokenHash: rawToken ? sha256(rawToken) : null,
        accessTokenEncrypted: rawToken ? this.encryption.encrypt(rawToken) : null,
        giftPreferences: p.giftPreferences ? { ...p.giftPreferences } : null,
        giftInfoCompleted: p.giftInfoCompleted,
      });
      clonedParticipants.push(cloned);
    }

    if (clonedParticipants.length > 0) {
      const savedParticipants = await this.participants.save(clonedParticipants);
      for (let i = 0; i < sourceParticipants.length; i++) {
        idMap.set(sourceParticipants[i].id, savedParticipants[i].id);
      }
    }

    if (source.familyGroups && source.familyGroups.length > 0) {
      newGroup.familyGroups = source.familyGroups
        .map((fam) => ({
          id: randomUUID(),
          name: fam.name,
          participantIds: fam.participantIds
            .map((oldId) => idMap.get(oldId))
            .filter((mapped): mapped is string => Boolean(mapped)),
        }))
        .filter((fam) => fam.participantIds.length >= 2);
      await this.groups.save(newGroup);
    }

    const clonedExclusions = sourceExclusions
      .map((ex) => {
        const participantId = idMap.get(ex.participantId);
        const excludedParticipantId = idMap.get(ex.excludedParticipantId);
        if (!participantId || !excludedParticipantId) return null;
        return this.exclusions.create({
          groupId: newGroup.id,
          participantId,
          excludedParticipantId,
        });
      })
      .filter((item): item is SecretSantaExclusion => item !== null);

    if (clonedExclusions.length > 0) {
      await this.exclusions.save(clonedExclusions);
    }

    return this.getGroupDetail(newGroup.id, user.id);
  }

  async deleteGroup(groupId: string, userId: string): Promise<void> {
    await this.requireOwner(groupId, userId);
    await this.groups.delete({ id: groupId });
  }

  // ==================== PARTICIPANTES (ORGANIZADOR) ====================

  async addParticipants(
    groupId: string,
    userId: string,
    items: AddParticipantDto[],
  ): Promise<ParticipantSummaryDto[]> {
    const group = await this.requireOwner(groupId, userId);
    if (group.status === 'finished') {
      throw new BadRequestException(i18nKey('secretSanta.groupFinished'));
    }
    if (group.status !== 'open') {
      throw new BadRequestException(i18nKey('secretSanta.groupAlreadyDrawn'));
    }

    const created: SecretSantaParticipant[] = [];
    const autoVerifiedIndices = new Set<number>();
    for (const item of items) {
      const rawToken = randomBytes(24).toString('base64url');
      const prefs = item.giftPreferences ?? null;
      const createdParticipant = this.participants.create({
        groupId,
        userId: null,
        displayName: item.displayName,
        nickname: item.nickname ?? null,
        contactEmail: item.contactEmail ?? null,
        whatsappPhone: item.whatsappPhone ?? null,
        claimStatus: 'unclaimed',
        accessTokenHash: sha256(rawToken),
        accessTokenEncrypted: this.encryption.encrypt(rawToken),
        giftPreferences: prefs,
        giftInfoCompleted: isGiftInfoComplete(prefs, group.giftFields),
      });
      if (await this.applyGlobalWhatsappVerification(createdParticipant, false)) {
        autoVerifiedIndices.add(created.length);
      }
      created.push(createdParticipant);
    }

    const saved = await this.participants.save(created);
    await this.notifyAutoVerifiedWhatsapp(
      group,
      saved.filter((_, idx) => autoVerifiedIndices.has(idx)),
    );
    return saved.map((p) =>
      ParticipantSummaryDto.from(p, { isOwner: true, currentUserId: userId }),
    );
  }

  async updateParticipant(
    groupId: string,
    participantId: string,
    userId: string,
    dto: UpdateParticipantDto,
  ): Promise<ParticipantSummaryDto> {
    const group = await this.requireOwner(groupId, userId);
    const participant = await this.findParticipantOrThrow(groupId, participantId);

    if (dto.displayName !== undefined) participant.displayName = dto.displayName;
    if (dto.nickname !== undefined) participant.nickname = dto.nickname;
    let newlyVerified = false;
    if (dto.contactEmail !== undefined) participant.contactEmail = dto.contactEmail;
    if (dto.whatsappPhone !== undefined && dto.whatsappPhone !== participant.whatsappPhone) {
      participant.whatsappPhone = dto.whatsappPhone;
      newlyVerified = await this.applyGlobalWhatsappVerification(participant, true);
    }
    if (dto.giftPreferences !== undefined) {
      participant.giftPreferences = this.mergePreferences(
        participant.giftPreferences,
        dto.giftPreferences,
      );
      participant.giftInfoCompleted = isGiftInfoComplete(
        participant.giftPreferences,
        group.giftFields,
      );
    }

    const saved = await this.saveParticipantWithAutoWhatsapp(group, participant, newlyVerified);
    return ParticipantSummaryDto.from(saved, { isOwner: true, currentUserId: userId });
  }

  async removeParticipant(groupId: string, participantId: string, userId: string): Promise<void> {
    const group = await this.requireOwner(groupId, userId);
    if (group.status !== 'open') {
      throw new BadRequestException(i18nKey('secretSanta.cannotRemoveAfterDraw'));
    }
    const participant = await this.findParticipantOrThrow(groupId, participantId);
    await this.participants.delete({ id: participant.id });

    // Remove o participante excluído de eventuais grupos familiares salvos
    if (group.familyGroups && group.familyGroups.length > 0) {
      let changed = false;
      group.familyGroups = group.familyGroups.map((f) => {
        if (!f.participantIds.includes(participant.id)) return f;
        changed = true;
        return { ...f, participantIds: f.participantIds.filter((pid) => pid !== participant.id) };
      });
      if (changed) await this.groups.save(group);
    }
  }

  async getParticipantInviteLink(
    groupId: string,
    participantId: string,
    userId: string,
  ): Promise<ParticipantInviteLinkDto> {
    await this.requireOwner(groupId, userId);
    const participant = await this.findParticipantOrThrow(groupId, participantId);

    if (participant.userId) {
      return {
        participantId: participant.id,
        displayName: participant.displayName,
        url: null,
        token: null,
        hasAccount: true,
        hasPin: Boolean(participant.pinHash),
      };
    }

    let token: string | null = null;
    if (participant.accessTokenEncrypted) {
      token = this.encryption.decrypt(participant.accessTokenEncrypted);
    } else if (!participant.accessTokenHash) {
      token = randomBytes(24).toString('base64url');
      participant.accessTokenHash = sha256(token);
      participant.accessTokenEncrypted = this.encryption.encrypt(token);
      await this.participants.save(participant);
    }

    return {
      participantId: participant.id,
      displayName: participant.displayName,
      url: token ? `${this.frontendUrl}/p/${token}` : null,
      token,
      hasAccount: false,
      hasPin: Boolean(participant.pinHash),
    };
  }

  async rotateParticipantLink(
    groupId: string,
    participantId: string,
    userId: string,
  ): Promise<ParticipantInviteLinkDto> {
    await this.requireOwner(groupId, userId);
    const participant = await this.findParticipantOrThrow(groupId, participantId);
    if (participant.userId) {
      throw new ConflictException(i18nKey('secretSanta.alreadyLinked'));
    }

    const token = randomBytes(24).toString('base64url');
    participant.accessTokenHash = sha256(token);
    participant.accessTokenEncrypted = this.encryption.encrypt(token);
    participant.pinHash = null;
    await this.participants.save(participant);

    return {
      participantId: participant.id,
      displayName: participant.displayName,
      url: `${this.frontendUrl}/p/${token}`,
      token,
      hasAccount: false,
      hasPin: false,
    };
  }

  // ==================== "SOU EU!" (LIBERAR NOME) ====================

  /**
   * Libera um nome caso alguém tenha clicado em "Sou eu!" por engano:
   * volta o participante para "Aguardando" e gera um novo link pessoal.
   */
  async releaseClaim(
    groupId: string,
    participantId: string,
    userId: string,
  ): Promise<ParticipantSummaryDto> {
    await this.requireOwner(groupId, userId);
    const participant = await this.findParticipantOrThrow(groupId, participantId);

    const freshToken = randomBytes(24).toString('base64url');
    participant.userId = null;
    participant.claimStatus = 'unclaimed';
    participant.pinHash = null;
    participant.pendingClaimUserId = null;
    participant.pendingClaimTokenHash = null;
    participant.pendingClaimEmail = null;
    participant.pendingClaimNote = null;
    participant.accessTokenHash = sha256(freshToken);
    participant.accessTokenEncrypted = this.encryption.encrypt(freshToken);
    participant.whatsappChatId = null;
    participant.whatsappOptInCode = null;
    participant.whatsappOptInAt = null;

    const saved = await this.participants.save(participant);
    return ParticipantSummaryDto.from(saved, { isOwner: true, currentUserId: userId });
  }

  // ==================== GRUPOS FAMILIARES ====================

  async addFamilyGroup(
    groupId: string,
    userId: string,
    dto: SaveFamilyGroupDto,
  ): Promise<FamilyGroupDto[]> {
    const group = await this.requireOwner(groupId, userId);
    const { uniqueIds, names } = await this.validateFamilyMembers(groupId, dto.participantIds);

    const next: FamilyGroup = {
      id: randomUUID(),
      name: dto.name,
      participantIds: uniqueIds,
    };
    group.familyGroups = [...(group.familyGroups ?? []), next];
    await this.groups.save(group);

    return group.familyGroups.map((f) => FamilyGroupDto.from(f, names));
  }

  async updateFamilyGroup(
    groupId: string,
    familyId: string,
    userId: string,
    dto: SaveFamilyGroupDto,
  ): Promise<FamilyGroupDto[]> {
    const group = await this.requireOwner(groupId, userId);
    const current = group.familyGroups ?? [];
    const idx = current.findIndex((f) => f.id === familyId);
    if (idx === -1) {
      throw new NotFoundException(i18nKey('secretSanta.familyNotFound'));
    }

    const { uniqueIds, names } = await this.validateFamilyMembers(groupId, dto.participantIds);
    const updated = [...current];
    updated[idx] = { id: familyId, name: dto.name, participantIds: uniqueIds };
    group.familyGroups = updated;
    await this.groups.save(group);

    return group.familyGroups.map((f) => FamilyGroupDto.from(f, names));
  }

  async removeFamilyGroup(groupId: string, familyId: string, userId: string): Promise<void> {
    const group = await this.requireOwner(groupId, userId);
    const current = group.familyGroups ?? [];
    const next = current.filter((f) => f.id !== familyId);
    if (next.length === current.length) {
      throw new NotFoundException(i18nKey('secretSanta.familyNotFound'));
    }
    group.familyGroups = next;
    await this.groups.save(group);
  }

  private async validateFamilyMembers(
    groupId: string,
    rawIds: string[],
  ): Promise<{ uniqueIds: string[]; names: Map<string, string> }> {
    const uniqueIds = [...new Set(rawIds)];
    if (uniqueIds.length < 2) {
      throw new BadRequestException(i18nKey('secretSanta.familyMinMembers'));
    }

    const participants = await this.participants.find({ where: { groupId } });
    const names = new Map(participants.map((p) => [p.id, p.displayName]));
    for (const pid of uniqueIds) {
      if (!names.has(pid)) {
        throw new NotFoundException(i18nKey('secretSanta.participantNotFound'));
      }
    }
    return { uniqueIds, names };
  }

  // ==================== RESTRIÇÕES ====================

  async addExclusion(
    groupId: string,
    userId: string,
    dto: CreateExclusionDto,
  ): Promise<ExclusionDto[]> {
    await this.requireOwner(groupId, userId);
    if (dto.participantId === dto.excludedParticipantId) {
      throw new BadRequestException(i18nKey('secretSanta.selfExclusion'));
    }

    const [a, b] = await Promise.all([
      this.findParticipantOrThrow(groupId, dto.participantId),
      this.findParticipantOrThrow(groupId, dto.excludedParticipantId),
    ]);

    const pairs: Array<[string, string]> = [[a.id, b.id]];
    if (dto.bidirectional !== false) pairs.push([b.id, a.id]);

    for (const [pId, exId] of pairs) {
      const exists = await this.exclusions.findOne({
        where: { groupId, participantId: pId, excludedParticipantId: exId },
      });
      if (!exists) {
        await this.exclusions.save(
          this.exclusions.create({
            groupId,
            participantId: pId,
            excludedParticipantId: exId,
          }),
        );
      }
    }

    return this.listExclusions(groupId);
  }

  async removeExclusion(groupId: string, exclusionId: string, userId: string): Promise<void> {
    await this.requireOwner(groupId, userId);
    const res = await this.exclusions.delete({ id: exclusionId, groupId });
    if (!res.affected) throw new NotFoundException(i18nKey('secretSanta.exclusionNotFound'));
  }

  // ==================== SORTEIO ====================

  async drawGroup(groupId: string, userId: string, dto: DrawGroupDto): Promise<GroupDetailDto> {
    const group = await this.requireOwner(groupId, userId);
    if (group.status !== 'open') {
      throw new BadRequestException(i18nKey('secretSanta.groupAlreadyDrawn'));
    }
    await this.executeDraw(group, userId, Boolean(dto.force), false);
    return this.getGroupDetail(groupId, userId);
  }

  async redrawGroup(groupId: string, userId: string, dto: DrawGroupDto): Promise<GroupDetailDto> {
    const group = await this.requireOwner(groupId, userId);
    if (group.status === 'finished') {
      throw new BadRequestException(i18nKey('secretSanta.groupFinished'));
    }
    await this.executeDraw(group, userId, Boolean(dto.force), true);
    return this.getGroupDetail(groupId, userId);
  }

  private async executeDraw(
    group: SecretSantaGroup,
    actorId: string,
    force: boolean,
    isRedraw: boolean,
  ): Promise<void> {
    const participants = await this.participants.find({ where: { groupId: group.id } });
    if (participants.length < 3) {
      throw new BadRequestException(i18nKey('secretSanta.minParticipants'));
    }

    if (group.requireGiftInfo && !force) {
      const missingCount = participants.filter((p) => !p.giftInfoCompleted).length;
      if (missingCount > 0) {
        throw new BadRequestException({
          key: i18nKey('secretSanta.missingGiftInfo'),
          args: { count: missingCount },
        });
      }
    }

    const exclusions = await this.exclusions.find({ where: { groupId: group.id } });
    const participantIdSet = new Set(participants.map((p) => p.id));
    const allRestrictions: Array<{ participantId: string; excludedParticipantId: string }> =
      exclusions.map((e) => ({
        participantId: e.participantId,
        excludedParticipantId: e.excludedParticipantId,
      }));

    // Expande cada grupo familiar salvo em restrições bidirecionais entre todos os integrantes
    for (const family of group.familyGroups ?? []) {
      const members = family.participantIds.filter((pid) => participantIdSet.has(pid));
      for (let i = 0; i < members.length; i++) {
        for (let j = 0; j < members.length; j++) {
          if (i !== j) {
            allRestrictions.push({
              participantId: members[i],
              excludedParticipantId: members[j],
            });
          }
        }
      }
    }

    const pairing = solveSecretSantaDraw(
      participants.map((p) => p.id),
      allRestrictions,
    );
    if (!pairing) {
      throw new BadRequestException(i18nKey('secretSanta.impossibleDraw'));
    }

    const now = new Date();
    await this.dataSource.transaction(async (manager) => {
      for (const participant of participants) {
        const assignedToId = pairing.get(participant.id) ?? null;
        await manager.update(
          SecretSantaParticipant,
          { id: participant.id },
          {
            assignedToId,
            revealedAt: null,
            giftBought: false,
            drawWhatsappSentAt: null,
          },
        );
        participant.assignedToId = assignedToId;
        participant.revealedAt = null;
        participant.giftBought = false;
        participant.drawWhatsappSentAt = null;
      }
      await manager.update(SecretSantaGroup, { id: group.id }, { status: 'drawn', drawnAt: now });
    });

    await this.audit.record(
      isRedraw ? AuditAction.SECRET_SANTA_REDRAWN : AuditAction.SECRET_SANTA_DRAWN,
      {
        actorId,
        target: { type: 'secret_santa_group', id: group.id },
        metadata: { participantCount: participants.length },
      },
    );

    await this.notifyParticipantsDrawn(group, participants);
  }

  // ==================== AÇÕES DO PARTICIPANTE LOGADO ====================

  async updateMyPreferences(
    groupId: string,
    userId: string,
    dto: UpdateMyPreferencesDto,
  ): Promise<MyParticipantDto> {
    const group = await this.findGroupOrThrow(groupId);
    const participant = await this.requireMyParticipant(groupId, userId);
    return this.applyPreferences(group, participant, dto);
  }

  async revealMyAssignment(groupId: string, userId: string): Promise<MyParticipantDto> {
    const group = await this.findGroupOrThrow(groupId);
    const participant = await this.requireMyParticipant(groupId, userId);
    return this.revealForParticipant(group, participant);
  }

  async updateMyGiftStatus(
    groupId: string,
    userId: string,
    dto: UpdateGiftStatusDto,
  ): Promise<MyParticipantDto> {
    const group = await this.findGroupOrThrow(groupId);
    const participant = await this.requireMyParticipant(groupId, userId);
    return this.applyGiftStatus(group, participant, dto.giftBought);
  }

  async listMyQuestions(groupId: string, userId: string): Promise<QuestionsListDto> {
    const participant = await this.requireMyParticipant(groupId, userId);
    return this.listQuestionsForParticipant(groupId, participant.id);
  }

  async askMyAssignedTarget(
    groupId: string,
    userId: string,
    dto: CreateQuestionDto,
  ): Promise<SecretSantaQuestionDto> {
    const group = await this.findGroupOrThrow(groupId);
    const participant = await this.requireMyParticipant(groupId, userId);
    return this.createQuestionForParticipant(group, participant, dto.question);
  }

  async answerMyQuestion(
    groupId: string,
    questionId: string,
    userId: string,
    dto: AnswerQuestionDto,
  ): Promise<SecretSantaQuestionDto> {
    const group = await this.findGroupOrThrow(groupId);
    const participant = await this.requireMyParticipant(groupId, userId);
    return this.answerQuestionForParticipant(group, participant, questionId, dto.answer);
  }

  // ==================== CONVITE PÚBLICO & "SOU EU!" ====================

  async getPublicInvite(code: string): Promise<PublicInviteGroupDto> {
    const group = await this.findByInviteCodeOrThrow(code);
    const participants = await this.participants.find({
      where: { groupId: group.id },
      order: { displayName: 'ASC' },
    });

    return {
      id: group.id,
      name: group.name,
      description: group.description,
      theme: group.theme,
      status: group.status,
      eventDate: group.eventDate,
      eventLocation: group.eventLocation,
      budgetMinCents: group.budgetMinCents,
      budgetMaxCents: group.budgetMaxCents,
      allowSelfJoin: group.allowSelfJoin,
      giftFields: group.giftFields,
      unclaimedParticipants: participants
        .filter((p) => p.claimStatus === 'unclaimed' && !p.userId)
        .map((p) => ({
          id: p.id,
          displayName: p.displayName,
          nickname: p.nickname,
        })),
      claimedParticipants: participants
        .filter((p) => p.claimStatus !== 'unclaimed' || Boolean(p.userId))
        .map((p) => ({
          id: p.id,
          displayName: p.displayName,
          nickname: p.nickname,
        })),
      totalParticipants: participants.length,
    };
  }

  async claimAsUser(code: string, participantId: string, user: User): Promise<ClaimResultDto> {
    const group = await this.findByInviteCodeOrThrow(code);
    const participant = await this.findParticipantOrThrow(group.id, participantId);

    if (participant.userId || participant.claimStatus !== 'unclaimed') {
      throw new ConflictException(i18nKey('secretSanta.participantAlreadyClaimed'));
    }

    const alreadyIn = await this.participants.findOne({
      where: { groupId: group.id, userId: user.id },
    });
    if (alreadyIn) {
      throw new ConflictException(i18nKey('secretSanta.alreadyParticipating'));
    }

    // Confirma na hora (sem precisar de aprovação do organizador)
    participant.userId = user.id;
    participant.contactEmail = user.email;
    participant.claimStatus = 'claimed';
    participant.accessTokenHash = null;
    participant.accessTokenEncrypted = null;
    participant.pinHash = null;
    participant.pendingClaimUserId = null;
    participant.pendingClaimTokenHash = null;
    participant.pendingClaimEmail = null;
    participant.pendingClaimNote = null;
    await this.participants.save(participant);

    return {
      participantId: participant.id,
      groupId: group.id,
      status: 'claimed',
      guestToken: null,
    };
  }

  async claimAsGuest(
    code: string,
    participantId: string,
    dto: GuestClaimParticipantDto,
  ): Promise<ClaimResultDto> {
    const group = await this.findByInviteCodeOrThrow(code);
    const participant = await this.findParticipantOrThrow(group.id, participantId);

    if (participant.userId || participant.claimStatus !== 'unclaimed') {
      throw new ConflictException(i18nKey('secretSanta.participantAlreadyClaimed'));
    }

    // Reutiliza o link individual já criado para o nome (ou gera um novo) e confirma na hora!
    // Mantemos o token cifrado para o organizador sempre poder reenviar no WhatsApp se a pessoa fechar a aba.
    const guestToken = participant.accessTokenEncrypted
      ? this.encryption.decrypt(participant.accessTokenEncrypted)
      : randomBytes(24).toString('base64url');

    participant.claimStatus = 'claimed';
    participant.accessTokenHash = sha256(guestToken);
    participant.accessTokenEncrypted = this.encryption.encrypt(guestToken);
    let newlyVerified = false;
    if (dto.email) participant.contactEmail = dto.email;
    if (dto.whatsappPhone !== undefined && dto.whatsappPhone !== participant.whatsappPhone) {
      participant.whatsappPhone = dto.whatsappPhone;
      newlyVerified = await this.applyGlobalWhatsappVerification(participant, true);
    }
    participant.pendingClaimUserId = null;
    participant.pendingClaimTokenHash = null;
    participant.pendingClaimEmail = null;
    participant.pendingClaimNote = null;
    await this.saveParticipantWithAutoWhatsapp(group, participant, newlyVerified);

    return {
      participantId: participant.id,
      groupId: group.id,
      status: 'claimed',
      guestToken,
    };
  }

  async joinAsUser(code: string, user: User, dto: JoinGroupDto): Promise<ClaimResultDto> {
    const group = await this.findByInviteCodeOrThrow(code);
    if (!group.allowSelfJoin) {
      throw new ForbiddenException(i18nKey('secretSanta.selfJoinDisabled'));
    }
    if (group.status !== 'open') {
      throw new BadRequestException(i18nKey('secretSanta.groupAlreadyDrawn'));
    }

    const existing = await this.participants.findOne({
      where: { groupId: group.id, userId: user.id },
    });
    if (existing) {
      throw new ConflictException(i18nKey('secretSanta.alreadyParticipating'));
    }

    const created = await this.participants.save(
      this.participants.create({
        groupId: group.id,
        userId: user.id,
        displayName: dto.displayName ?? user.name,
        nickname: dto.nickname ?? null,
        contactEmail: user.email,
        claimStatus: 'claimed',
        giftPreferences: null,
        giftInfoCompleted: false,
      }),
    );

    return {
      participantId: created.id,
      groupId: group.id,
      status: 'claimed',
      guestToken: null,
    };
  }

  async joinAsGuest(code: string, dto: GuestJoinGroupDto): Promise<ClaimResultDto> {
    const group = await this.findByInviteCodeOrThrow(code);
    if (!group.allowSelfJoin) {
      throw new ForbiddenException(i18nKey('secretSanta.selfJoinDisabled'));
    }
    if (group.status !== 'open') {
      throw new BadRequestException(i18nKey('secretSanta.groupAlreadyDrawn'));
    }

    const guestToken = randomBytes(24).toString('base64url');
    const draft = this.participants.create({
      groupId: group.id,
      userId: null,
      displayName: dto.displayName,
      nickname: dto.nickname ?? null,
      contactEmail: dto.email ?? null,
      whatsappPhone: dto.whatsappPhone ?? null,
      claimStatus: 'claimed',
      accessTokenHash: sha256(guestToken),
      // Mantém o token cifrado para o organizador poder reenviar no WhatsApp se a pessoa perder a aba
      accessTokenEncrypted: this.encryption.encrypt(guestToken),
      giftPreferences: null,
      giftInfoCompleted: false,
    });
    const newlyVerified = await this.applyGlobalWhatsappVerification(draft, false);
    const created = await this.saveParticipantWithAutoWhatsapp(group, draft, newlyVerified);

    return {
      participantId: created.id,
      groupId: group.id,
      status: 'claimed',
      guestToken,
    };
  }

  // ==================== PORTAL DO CONVIDADO (/p/:token) ====================

  async getGuestPortal(token: string, pinSessionToken?: string): Promise<GuestPortalDto> {
    const participant = await this.findByGuestTokenOrThrow(token);
    const group = await this.findGroupOrThrow(participant.groupId);
    const participantCount = await this.participants.count({ where: { groupId: group.id } });

    const groupInfo = {
      id: group.id,
      name: group.name,
      description: group.description,
      theme: group.theme,
      status: group.status,
      eventDate: group.eventDate,
      eventLocation: group.eventLocation,
      budgetMinCents: group.budgetMinCents,
      budgetMaxCents: group.budgetMaxCents,
      giftFields: group.giftFields,
      participantCount,
      whatsappBotEnabled: this.waha.isEnabled() && Boolean(this.waha.botPhone),
      whatsappBotPhone: this.waha.botPhone,
    };

    // Primeiro acesso via link individual marca o participante como confirmado ("claimed")
    if (participant.claimStatus === 'unclaimed') {
      participant.claimStatus = 'claimed';
      await this.participants.save(participant);
    }

    const requiresPin = Boolean(participant.pinHash);
    const unlocked =
      !requiresPin || (await this.isValidPinSession(participant.id, pinSessionToken));

    if (!unlocked) {
      return {
        requiresPin: true,
        unlocked: false,
        claimStatus: participant.claimStatus,
        shouldPromptEmailLink: false,
        group: groupInfo,
        participant: null,
      };
    }

    const assignedTo = participant.assignedToId
      ? await this.participants.findOne({ where: { id: participant.assignedToId } })
      : null;

    return {
      requiresPin,
      unlocked: true,
      claimStatus: participant.claimStatus,
      shouldPromptEmailLink: !participant.userId,
      group: groupInfo,
      participant: MyParticipantDto.from(participant, assignedTo),
    };
  }

  async setGuestPin(token: string, pin: string): Promise<GuestPinSessionDto> {
    const participant = await this.requireActiveGuest(token);
    if (participant.pinHash) {
      throw new ConflictException(i18nKey('secretSanta.pinAlreadySet'));
    }

    participant.pinHash = await hashPassword(pin);
    await this.participants.save(participant);
    return { pinSessionToken: await this.signPinSession(participant.id) };
  }

  async verifyGuestPin(token: string, pin: string): Promise<GuestPinSessionDto> {
    const participant = await this.requireActiveGuest(token);
    const ok = await verifyPassword(pin, participant.pinHash);
    if (!ok) {
      throw new UnauthorizedException(i18nKey('secretSanta.invalidPin'));
    }
    return { pinSessionToken: await this.signPinSession(participant.id) };
  }

  async updateGuestPreferences(
    token: string,
    dto: UpdateMyPreferencesDto,
    pinSessionToken?: string,
  ): Promise<MyParticipantDto> {
    const participant = await this.requireUnlockedGuest(token, pinSessionToken);
    const group = await this.findGroupOrThrow(participant.groupId);
    return this.applyPreferences(group, participant, dto);
  }

  async revealGuestAssignment(token: string, pinSessionToken?: string): Promise<MyParticipantDto> {
    const participant = await this.requireUnlockedGuest(token, pinSessionToken);
    const group = await this.findGroupOrThrow(participant.groupId);
    return this.revealForParticipant(group, participant);
  }

  async updateGuestGiftStatus(
    token: string,
    dto: UpdateGiftStatusDto,
    pinSessionToken?: string,
  ): Promise<MyParticipantDto> {
    const participant = await this.requireUnlockedGuest(token, pinSessionToken);
    const group = await this.findGroupOrThrow(participant.groupId);
    return this.applyGiftStatus(group, participant, dto.giftBought);
  }

  async listGuestQuestions(token: string, pinSessionToken?: string): Promise<QuestionsListDto> {
    const participant = await this.requireUnlockedGuest(token, pinSessionToken);
    return this.listQuestionsForParticipant(participant.groupId, participant.id);
  }

  async askGuestTarget(
    token: string,
    dto: CreateQuestionDto,
    pinSessionToken?: string,
  ): Promise<SecretSantaQuestionDto> {
    const participant = await this.requireUnlockedGuest(token, pinSessionToken);
    const group = await this.findGroupOrThrow(participant.groupId);
    return this.createQuestionForParticipant(group, participant, dto.question);
  }

  async answerGuestQuestion(
    token: string,
    questionId: string,
    dto: AnswerQuestionDto,
    pinSessionToken?: string,
  ): Promise<SecretSantaQuestionDto> {
    const participant = await this.requireUnlockedGuest(token, pinSessionToken);
    const group = await this.findGroupOrThrow(participant.groupId);
    return this.answerQuestionForParticipant(group, participant, questionId, dto.answer);
  }

  async linkGuestEmail(
    token: string,
    dto: GuestLinkEmailDto,
    pinSessionToken?: string,
  ): Promise<GuestLinkEmailResultDto> {
    const participant = await this.requireUnlockedGuest(token, pinSessionToken);
    const group = await this.findGroupOrThrow(participant.groupId);

    let newlyVerified = false;
    participant.contactEmail = dto.email;
    if (dto.whatsappPhone !== undefined && dto.whatsappPhone !== participant.whatsappPhone) {
      participant.whatsappPhone = dto.whatsappPhone;
      newlyVerified = await this.applyGlobalWhatsappVerification(participant, true);
    } else if (participant.whatsappPhone && !participant.whatsappOptInAt) {
      newlyVerified = await this.applyGlobalWhatsappVerification(participant, false);
    }
    await this.saveParticipantWithAutoWhatsapp(group, participant, newlyVerified);

    const existingUser = await this.users.findByEmail(dto.email);
    const accountExists = Boolean(existingUser && existingUser.isActive);
    let emailSent = false;

    if (dto.sendEmail !== false) {
      const portalUrl = `${this.frontendUrl}/p/${encodeURIComponent(token)}`;
      const redirect = encodeURIComponent(`/p/${token}`);
      const emailParam = encodeURIComponent(dto.email);
      const accountUrl = accountExists
        ? `${this.frontendUrl}/login?redirect=${redirect}&email=${emailParam}`
        : `${this.frontendUrl}/register?redirect=${redirect}&email=${emailParam}`;

      emailSent = await this.mail.sendSecretSantaLinkEmail(
        { name: participant.displayName, email: dto.email, locale: existingUser?.locale },
        {
          groupName: group.name,
          portalUrl,
          accountUrl,
          accountExists,
        },
      );
    }

    return { email: dto.email, emailSent, accountExists };
  }

  async linkGuestToAccount(
    token: string,
    user: User,
    pinSessionToken?: string,
  ): Promise<GroupDetailDto> {
    const participant = await this.requireUnlockedGuest(token, pinSessionToken);
    if (participant.userId) {
      throw new ConflictException(i18nKey('secretSanta.alreadyLinked'));
    }

    const alreadyIn = await this.participants.findOne({
      where: { groupId: participant.groupId, userId: user.id },
    });
    if (alreadyIn) {
      throw new ConflictException(i18nKey('secretSanta.alreadyParticipating'));
    }

    participant.userId = user.id;
    participant.contactEmail = user.email;
    participant.claimStatus = 'claimed';
    participant.accessTokenHash = null;
    participant.accessTokenEncrypted = null;
    participant.pinHash = null;
    await this.participants.save(participant);

    await this.audit.record(AuditAction.SECRET_SANTA_ACCOUNT_LINKED, {
      actorId: user.id,
      target: { type: 'secret_santa_group', id: participant.groupId },
      metadata: { participantId: participant.id },
    });

    return this.getGroupDetail(participant.groupId, user.id);
  }

  // ==================== WHATSAPP OPT-IN & WEBHOOK (WAHA) ====================

  async requestMyWhatsappOptIn(
    groupId: string,
    userId: string,
    dto: RequestWhatsappOptInDto,
  ): Promise<WhatsappOptInDto> {
    const group = await this.findGroupOrThrow(groupId);
    const participant = await this.requireMyParticipant(groupId, userId);
    return this.prepareWhatsappOptIn(group, participant, dto.whatsappPhone);
  }

  async requestGuestWhatsappOptIn(
    token: string,
    dto: RequestWhatsappOptInDto,
    pinSessionToken?: string,
  ): Promise<WhatsappOptInDto> {
    const participant = await this.requireUnlockedGuest(token, pinSessionToken);
    const group = await this.findGroupOrThrow(participant.groupId);
    return this.prepareWhatsappOptIn(group, participant, dto.whatsappPhone);
  }

  private async prepareWhatsappOptIn(
    group: SecretSantaGroup,
    participant: SecretSantaParticipant,
    whatsappPhone?: string | null,
  ): Promise<WhatsappOptInDto> {
    let changed = false;
    let phoneChanged = false;
    if (whatsappPhone !== undefined && whatsappPhone !== participant.whatsappPhone) {
      participant.whatsappPhone = whatsappPhone;
      changed = true;
      phoneChanged = true;
    }
    if (!participant.whatsappOptInCode) {
      participant.whatsappOptInCode = this.waha.generateOptInCode();
      changed = true;
    }
    const autoVerified = await this.applyGlobalWhatsappVerification(participant, phoneChanged);
    if (changed || autoVerified || phoneChanged) {
      await this.saveParticipantWithAutoWhatsapp(group, participant, autoVerified);
    }

    const prompt = this.waha.buildOptInPrompt(participant.whatsappOptInCode, group.name);
    return {
      enabled: this.waha.isEnabled() && Boolean(prompt.botPhone),
      optedIn: Boolean(participant.whatsappOptInAt && participant.whatsappChatId),
      optedInAt: participant.whatsappOptInAt,
      whatsappPhone: participant.whatsappPhone,
      code: prompt.code,
      botPhone: prompt.botPhone,
      whatsappUrl: prompt.whatsappUrl,
      messageText: prompt.messageText,
    };
  }

  /**
   * Recebe eventos do WAHA (`message` / `message.any`).
   *
   * - Qualquer pessoa que manda mensagem ao bot tem seu número salvo globalmente como verificado
   *   (`secret_santa_whatsapp_contacts`), evitando que precise mandar de novo em outros sorteios
   *   ou ao cadastrar filhos/familiares com o mesmo celular.
   * - Ativa automaticamente tanto o participante identificado pelo código (se veio) quanto TODOS
   *   os participantes que tiverem o mesmo telefone normalizado (resolvendo +55 e 9º dígito).
   */
  async handleWahaWebhook(
    body: Record<string, unknown>,
    providedSecret?: string,
  ): Promise<WahaWebhookAckDto> {
    if (!this.waha.verifyWebhookSecret(providedSecret)) {
      throw new UnauthorizedException(i18nKey('secretSanta.invalidWebhookSecret'));
    }

    const event = typeof body?.event === 'string' ? body.event : '';
    if (event !== 'message' && event !== 'message.any') {
      return { matched: false, participantId: null };
    }

    const payload = (body?.payload ?? {}) as Record<string, unknown>;
    const fromMe = Boolean(payload.fromMe);
    const from = typeof payload.from === 'string' ? payload.from.trim() : '';
    const text = typeof payload.body === 'string' ? payload.body : '';

    if (fromMe || !from || from.endsWith('@g.us')) {
      return { matched: false, participantId: null };
    }

    const code = this.waha.extractOptInCode(text);
    const codeMatch = code
      ? await this.participants.findOne({ where: { whatsappOptInCode: code } })
      : null;

    // Descobre o telefone real do remetente (payload @c.us / SenderAlt -> endpoint /lids do WAHA -> telefone do código)
    let senderPhone = extractSenderPhoneFromWahaPayload(payload);
    if (!senderPhone && from.toLowerCase().endsWith('@lid')) {
      const resolved = await this.waha.resolvePhoneFromLid(from);
      senderPhone = extractDigitsPhone(resolved);
    }
    if (!senderPhone && codeMatch?.whatsappPhone) {
      senderPhone = extractDigitsPhone(codeMatch.whatsappPhone);
    }

    const phoneKey = canonicalPhoneKey(senderPhone);
    const now = new Date();
    let isNewGlobalContact = false;

    if (phoneKey) {
      isNewGlobalContact = await this.upsertGlobalWhatsappContact(phoneKey, senderPhone, from, now);
    }

    // Reúne todos os participantes que devem ser ativados (por código e/ou pelo mesmo telefone)
    const toActivate = new Map<string, SecretSantaParticipant>();
    if (codeMatch) {
      toActivate.set(codeMatch.id, codeMatch);
    }
    if (phoneKey) {
      const withPhone = await this.participants
        .createQueryBuilder('p')
        .where('p.whatsappPhone IS NOT NULL')
        .getMany();
      for (const candidate of withPhone) {
        if (canonicalPhoneKey(candidate.whatsappPhone) === phoneKey) {
          toActivate.set(candidate.id, candidate);
        }
      }
    }

    const matchedList = [...toActivate.values()];
    const newlyActivated: SecretSantaParticipant[] = [];
    for (const p of matchedList) {
      const wasActive = Boolean(p.whatsappOptInAt && p.whatsappChatId === from);
      p.whatsappChatId = from;
      if (!p.whatsappOptInAt) p.whatsappOptInAt = now;
      if (!p.whatsappPhone && senderPhone) p.whatsappPhone = senderPhone;
      if (!wasActive || (codeMatch && p.id === codeMatch.id)) {
        newlyActivated.push(p);
      }
    }

    if (matchedList.length > 0) {
      await this.participants.save(matchedList);
    }

    // Só responde no WhatsApp se ativou alguém novo, veio código explícito ou é 1º contato global
    if (newlyActivated.length === 1) {
      const p = newlyActivated[0];
      const group = await this.findGroupOrThrow(p.groupId);
      const accessUrl = this.participantAccessUrl(group, p);
      const reply =
        `✅ Pronto, ${p.displayName}! Avisos do Papelzin ativados para "${group.name}".\n\n` +
        `Seu número já fica salvo: se usar este mesmo celular em outro participante ou sorteio, ativa automaticamente! 🎁\n\n` +
        `Seu acesso: ${accessUrl}`;
      await this.waha.sendText(from, reply);
      return { matched: true, participantId: p.id };
    }

    if (newlyActivated.length > 1) {
      const lines: string[] = [];
      for (const p of newlyActivated) {
        const group = await this.findGroupOrThrow(p.groupId);
        lines.push(`• *${p.displayName}* (${group.name}): ${this.participantAccessUrl(group, p)}`);
      }
      const reply =
        `✅ Pronto! Ativei os avisos do Papelzin no seu WhatsApp para ${newlyActivated.length} participações:\n\n` +
        `${lines.join('\n')}\n\n` +
        `Este número já fica verificado para seus próximos sorteios! 🎁`;
      await this.waha.sendText(from, reply);
      return { matched: true, participantId: newlyActivated[0].id };
    }

    if (isNewGlobalContact) {
      const reply =
        `✅ Número verificado no Papelzin!\n\n` +
        `Agora é só informar este celular no site do sorteio que seus avisos no WhatsApp já ficam ativos automaticamente. 🎁`;
      await this.waha.sendText(from, reply);
      return { matched: true, participantId: null };
    }

    return { matched: false, participantId: null };
  }

  /**
   * Dispara um lembrete pelo bot WAHA SOMENTE para participantes que confirmaram opt-in.
   * Mensagem única sai na hora; lote (2+ pessoas) entra na fila anti-bloqueio (20–60s).
   */
  async notifyOptedInWhatsapp(
    groupId: string,
    userId: string,
    dto: NotifyWhatsappGroupDto,
  ): Promise<WhatsappNotifyResultDto> {
    const group = await this.requireOwner(groupId, userId);
    if (!this.waha.isEnabled()) {
      throw new BadRequestException(i18nKey('secretSanta.whatsappBotDisabled'));
    }

    const participants = await this.participants.find({ where: { groupId } });
    const batch: Array<{ chatId: string; text: string }> = [];
    let skipped = 0;

    for (const p of participants) {
      if (!p.whatsappOptInAt || !p.whatsappChatId) {
        skipped++;
        continue;
      }
      const accessUrl = this.participantAccessUrl(group, p);
      const customLine = dto.message ? `${dto.message}\n\n` : '';
      const statusHint =
        group.status === 'open'
          ? 'Acesse seu link para conferir ou preencher seus dados de presente:'
          : 'Acesse seu link para abrir seu papelzin e ver perguntas anônimas:';
      const text = `🎁 *${group.name}* (${this.config.get<string>('app.name', 'Papelzin')})\n\nOi, ${p.displayName}!\n${customLine}${statusHint}\n${accessUrl}`;
      batch.push({ chatId: p.whatsappChatId, text });
    }

    const result = await this.waha.sendBatch(batch);
    return {
      sent: result.sent,
      queued: result.queued,
      skipped: skipped + result.failed,
    };
  }

  /**
   * Exclusivo para ADMIN: força a ativação do WhatsApp de um participante mesmo sem ele ter
   * mandado mensagem antes ao bot. Consulta o `chatId` canônico no WAHA (resolvendo o 9º dígito),
   * registra o contato globalmente e ativa o participante (e outros com o mesmo celular), sem
   * disparar mensagem na hora para que os envios continuem respeitando a fila anti-bloqueio.
   */
  async forceActivateWhatsapp(
    groupId: string,
    participantId: string,
    userId: string,
    dto: RequestWhatsappOptInDto,
  ): Promise<ParticipantSummaryDto> {
    const group = await this.findGroupOrThrow(groupId);
    const participant = await this.findParticipantOrThrow(group.id, participantId);
    const rawPhone = dto.whatsappPhone ?? participant.whatsappPhone;
    const digitsPhone = extractDigitsPhone(rawPhone);
    const phoneKey = canonicalPhoneKey(rawPhone);

    if (!digitsPhone || !phoneKey) {
      throw new BadRequestException(i18nKey('secretSanta.invalidWhatsappPhone'));
    }

    const resolved = await this.waha.resolveChatIdForPhone(digitsPhone);
    if (!resolved.exists || !resolved.chatId) {
      throw new BadRequestException(i18nKey('secretSanta.whatsappNumberNotFound'));
    }

    const now = new Date();
    await this.upsertGlobalWhatsappContact(phoneKey, digitsPhone, resolved.chatId, now);

    participant.whatsappPhone = rawPhone ?? digitsPhone;
    participant.whatsappChatId = resolved.chatId;
    participant.whatsappOptInAt = participant.whatsappOptInAt ?? now;
    const saved = await this.participants.save(participant);

    return ParticipantSummaryDto.from(saved, { isOwner: true, currentUserId: userId });
  }

  /**
   * Reenvia instantaneamente pelo WhatsApp (sem fila) o resultado do sorteio (quem a pessoa tirou
   * + preferências + recado de sugestão) para UM participante específico, sem expor o resultado
   * na resposta da API (preserva o sigilo do organizador).
   */
  async resendDrawnWhatsapp(
    groupId: string,
    participantId: string,
    userId: string,
  ): Promise<TestWhatsappResultDto> {
    const group = await this.requireOwner(groupId, userId);
    if (group.status === 'open') {
      throw new BadRequestException(i18nKey('secretSanta.groupNotDrawn'));
    }
    if (!this.waha.isEnabled()) {
      throw new BadRequestException(i18nKey('secretSanta.whatsappBotDisabled'));
    }

    const participant = await this.findParticipantOrThrow(group.id, participantId);
    if (!participant.assignedToId) {
      throw new BadRequestException(i18nKey('secretSanta.groupNotDrawn'));
    }
    if (!participant.whatsappOptInAt || !participant.whatsappChatId) {
      throw new BadRequestException(i18nKey('secretSanta.whatsappNotOptedIn'));
    }

    const target = await this.participants.findOne({ where: { id: participant.assignedToId } });
    const revealUrl = this.participantAccessUrl(group, participant);
    const msg = buildDrawnWhatsappMessage({
      groupName: group.name,
      giverName: participant.displayName,
      target,
      revealUrl,
    });
    const sent = await this.waha.sendText(participant.whatsappChatId, msg);
    if (sent) {
      await this.participants.update({ id: participant.id }, { drawWhatsappSentAt: new Date() });
    }
    return { sent, chatId: participant.whatsappChatId };
  }

  /**
   * Reenvia o resultado do sorteio pelo WhatsApp APENAS para participantes com WhatsApp ativo
   * que ainda não têm entrega confirmada (`drawWhatsappSentAt === null`).
   * 1 pessoa sai na hora; 2+ entram na fila anti-bloqueio (20–60s).
   */
  async resendPendingDrawWhatsapp(
    groupId: string,
    userId: string,
  ): Promise<WhatsappNotifyResultDto> {
    const group = await this.requireOwner(groupId, userId);
    if (group.status === 'open') {
      throw new BadRequestException(i18nKey('secretSanta.groupNotDrawn'));
    }
    if (!this.waha.isEnabled()) {
      throw new BadRequestException(i18nKey('secretSanta.whatsappBotDisabled'));
    }

    const participants = await this.participants.find({ where: { groupId } });
    const byId = new Map(participants.map((p) => [p.id, p]));
    const batch: WhatsappMessageItem[] = [];
    let skipped = 0;

    for (const p of participants) {
      if (p.drawWhatsappSentAt) continue;
      if (!p.whatsappOptInAt || !p.whatsappChatId || !p.assignedToId) {
        skipped++;
        continue;
      }
      const target = byId.get(p.assignedToId) ?? null;
      const msg = buildDrawnWhatsappMessage({
        groupName: group.name,
        giverName: p.displayName,
        target,
        revealUrl: this.participantAccessUrl(group, p),
      });
      batch.push({ chatId: p.whatsappChatId, text: msg, drawParticipantId: p.id });
    }

    const result = await this.waha.sendBatch(batch, this.markDrawWhatsappDelivered);
    return {
      sent: result.sent,
      queued: result.queued,
      skipped: skipped + result.failed,
    };
  }

  /**
   * Exclusivo para ADMIN: envia uma mensagem de teste na hora (com "digitando..." e
   * `linkPreview: false`) para validar a conexão WAHA e o número informado.
   */
  async sendAdminTestWhatsapp(dto: TestWhatsappMessageDto): Promise<TestWhatsappResultDto> {
    if (!this.waha.isEnabled()) {
      throw new BadRequestException(i18nKey('secretSanta.whatsappBotDisabled'));
    }
    const digitsPhone = extractDigitsPhone(dto.whatsappPhone);
    if (!digitsPhone) {
      throw new BadRequestException(i18nKey('secretSanta.invalidWhatsappPhone'));
    }
    const resolved = await this.waha.resolveChatIdForPhone(digitsPhone);
    if (!resolved.exists || !resolved.chatId) {
      throw new BadRequestException(i18nKey('secretSanta.whatsappNumberNotFound'));
    }

    const text =
      dto.message ??
      `🤖 Teste do bot ${this.config.get<string>('app.name', 'Papelzin')} (digitando + sem link preview):\n${this.frontendUrl}`;
    const sent = await this.waha.sendText(resolved.chatId, text);
    return { sent, chatId: resolved.chatId };
  }

  private async upsertGlobalWhatsappContact(
    phoneKey: string,
    rawPhone: string | null,
    chatId: string,
    verifiedAt: Date,
  ): Promise<boolean> {
    const existing = await this.whatsappContacts.findOne({ where: { phoneKey } });
    if (existing) {
      existing.chatId = chatId;
      existing.rawPhone = rawPhone ?? existing.rawPhone;
      existing.verifiedAt = verifiedAt;
      await this.whatsappContacts.save(existing);
      return false;
    }
    await this.whatsappContacts.save(
      this.whatsappContacts.create({ phoneKey, rawPhone, chatId, verifiedAt }),
    );
    return true;
  }

  // ==================== HELPERS INTERNOS ====================

  /**
   * Confere se o `whatsappPhone` do participante já pertence a um número verificado globalmente.
   * Se sim, ativa o WhatsApp na hora sem pedir nova mensagem ao bot. Se o telefone foi alterado
   * para um número ainda não verificado, limpa o opt-in antigo para evitar envio ao número errado.
   */
  private async applyGlobalWhatsappVerification(
    participant: SecretSantaParticipant,
    phoneChanged: boolean,
  ): Promise<boolean> {
    const key = canonicalPhoneKey(participant.whatsappPhone);
    if (!key) {
      if (phoneChanged) {
        participant.whatsappChatId = null;
        participant.whatsappOptInAt = null;
      }
      return false;
    }

    const contact = await this.whatsappContacts.findOne({ where: { phoneKey: key } });
    if (contact) {
      const alreadyActiveHere = Boolean(
        participant.whatsappOptInAt && participant.whatsappChatId === contact.chatId,
      );
      participant.whatsappChatId = contact.chatId;
      participant.whatsappOptInAt = participant.whatsappOptInAt ?? new Date();
      return !alreadyActiveHere;
    }

    if (phoneChanged) {
      participant.whatsappChatId = null;
      participant.whatsappOptInAt = null;
    }
    return false;
  }

  /** Salva o participante e dispara o link no WhatsApp quando auto-verificado por número global. */
  private async saveParticipantWithAutoWhatsapp(
    group: SecretSantaGroup,
    participant: SecretSantaParticipant,
    newlyVerified: boolean,
  ): Promise<SecretSantaParticipant> {
    const saved = await this.participants.save(participant);
    if (newlyVerified) {
      await this.notifyAutoVerifiedWhatsapp(group, [saved]);
    }
    return saved;
  }

  /**
   * Quando um número JÁ verificado globalmente é preenchido em um novo participante (ex.: mãe
   * cadastrando o filho), envia a confirmação + link pessoal desse participante no WhatsApp.
   */
  private async notifyAutoVerifiedWhatsapp(
    group: SecretSantaGroup,
    participants: SecretSantaParticipant[],
  ): Promise<void> {
    if (!this.waha.isEnabled() || participants.length === 0) return;
    const messages = participants.map((p) => ({
      chatId: p.whatsappChatId!,
      text:
        `✅ *${p.displayName}* foi vinculado(a) ao seu WhatsApp no sorteio "${group.name}"!\n\n` +
        `Como este número já estava verificado no Papelzin, você vai receber os avisos do sorteio e perguntas anônimas por aqui automaticamente. 🎁\n\n` +
        `Acesso de ${p.displayName}: ${this.participantAccessUrl(group, p)}`,
    }));
    await this.waha.sendBatch(messages);
  }

  private async applyPreferences(
    group: SecretSantaGroup,
    participant: SecretSantaParticipant,
    dto: UpdateMyPreferencesDto,
  ): Promise<MyParticipantDto> {
    let newlyVerified = false;
    if (dto.displayName !== undefined) participant.displayName = dto.displayName;
    if (dto.nickname !== undefined) participant.nickname = dto.nickname;
    if (dto.whatsappPhone !== undefined && dto.whatsappPhone !== participant.whatsappPhone) {
      participant.whatsappPhone = dto.whatsappPhone;
      newlyVerified = await this.applyGlobalWhatsappVerification(participant, true);
    }
    participant.giftPreferences = this.mergePreferences(
      participant.giftPreferences,
      dto.giftPreferences,
    );
    participant.giftInfoCompleted = isGiftInfoComplete(
      participant.giftPreferences,
      group.giftFields,
    );

    const saved = await this.saveParticipantWithAutoWhatsapp(group, participant, newlyVerified);
    const assignedTo = saved.assignedToId
      ? await this.participants.findOne({ where: { id: saved.assignedToId } })
      : null;
    return MyParticipantDto.from(saved, assignedTo);
  }

  private async revealForParticipant(
    group: SecretSantaGroup,
    participant: SecretSantaParticipant,
  ): Promise<MyParticipantDto> {
    if (group.status === 'open' || !participant.assignedToId) {
      throw new BadRequestException(i18nKey('secretSanta.groupNotDrawn'));
    }
    if (!participant.revealedAt) {
      participant.revealedAt = new Date();
      await this.participants.save(participant);
    }
    const assignedTo = await this.participants.findOne({ where: { id: participant.assignedToId } });
    return MyParticipantDto.from(participant, assignedTo);
  }

  private async applyGiftStatus(
    group: SecretSantaGroup,
    participant: SecretSantaParticipant,
    giftBought: boolean,
  ): Promise<MyParticipantDto> {
    if (group.status === 'open') {
      throw new BadRequestException(i18nKey('secretSanta.groupNotDrawn'));
    }
    participant.giftBought = giftBought;
    const saved = await this.participants.save(participant);
    const assignedTo = saved.assignedToId
      ? await this.participants.findOne({ where: { id: saved.assignedToId } })
      : null;
    return MyParticipantDto.from(saved, assignedTo);
  }

  private async listQuestionsForParticipant(
    groupId: string,
    participantId: string,
  ): Promise<QuestionsListDto> {
    const [sent, received] = await Promise.all([
      this.questions.find({
        where: { groupId, askerParticipantId: participantId },
        order: { createdAt: 'ASC' },
      }),
      this.questions.find({
        where: { groupId, targetParticipantId: participantId },
        order: { createdAt: 'ASC' },
      }),
    ]);

    return {
      sent: sent.map((q) => SecretSantaQuestionDto.from(q, 'sent')),
      received: received.map((q) => SecretSantaQuestionDto.from(q, 'received')),
    };
  }

  private async createQuestionForParticipant(
    group: SecretSantaGroup,
    participant: SecretSantaParticipant,
    text: string,
  ): Promise<SecretSantaQuestionDto> {
    if (group.status === 'open' || !participant.assignedToId) {
      throw new BadRequestException(i18nKey('secretSanta.groupNotDrawn'));
    }
    if (!participant.revealedAt) {
      throw new BadRequestException(i18nKey('secretSanta.cannotAskBeforeReveal'));
    }

    const saved = await this.questions.save(
      this.questions.create({
        groupId: group.id,
        askerParticipantId: participant.id,
        targetParticipantId: participant.assignedToId,
        question: text,
        answer: null,
        answeredAt: null,
      }),
    );

    const target = await this.participants.findOne({ where: { id: participant.assignedToId } });
    if (target) {
      await this.notifyQuestionParticipant(group, target, false, text);
    }

    return SecretSantaQuestionDto.from(saved, 'sent');
  }

  private async answerQuestionForParticipant(
    group: SecretSantaGroup,
    participant: SecretSantaParticipant,
    questionId: string,
    answer: string,
  ): Promise<SecretSantaQuestionDto> {
    const question = await this.questions.findOne({
      where: { id: questionId, groupId: group.id, targetParticipantId: participant.id },
    });
    if (!question) throw new NotFoundException(i18nKey('secretSanta.questionNotFound'));
    if (question.answer !== null) {
      throw new ConflictException(i18nKey('secretSanta.questionAlreadyAnswered'));
    }

    question.answer = answer;
    question.answeredAt = new Date();
    const saved = await this.questions.save(question);

    const asker = await this.participants.findOne({ where: { id: question.askerParticipantId } });
    if (asker) {
      await this.notifyQuestionParticipant(group, asker, true, answer);
    }

    return SecretSantaQuestionDto.from(saved, 'received');
  }

  private readonly markDrawWhatsappDelivered = async (item: WhatsappMessageItem): Promise<void> => {
    if (!item.drawParticipantId) return;
    await this.participants.update(
      { id: item.drawParticipantId },
      { drawWhatsappSentAt: new Date() },
    );
  };

  private async notifyParticipantsDrawn(
    group: SecretSantaGroup,
    participants: SecretSantaParticipant[],
  ): Promise<void> {
    const byId = new Map(participants.map((p) => [p.id, p]));
    const whatsappBatch: WhatsappMessageItem[] = [];
    for (const p of participants) {
      const revealUrl = this.participantAccessUrl(group, p);
      const recipient = await this.resolveNotificationRecipient(p);
      if (recipient) {
        try {
          await this.mail.sendSecretSantaDrawn(recipient, { groupName: group.name, revealUrl });
        } catch (err) {
          this.logger.warn(`Falha ao notificar sorteio: ${(err as Error).message}`);
        }
      }
      if (p.whatsappOptInAt && p.whatsappChatId && this.waha.isEnabled()) {
        const target = p.assignedToId ? (byId.get(p.assignedToId) ?? null) : null;
        const msg = buildDrawnWhatsappMessage({
          groupName: group.name,
          giverName: p.displayName,
          target,
          revealUrl,
        });
        whatsappBatch.push({ chatId: p.whatsappChatId, text: msg, drawParticipantId: p.id });
      }
    }
    if (whatsappBatch.length > 0) {
      await this.waha.sendBatch(whatsappBatch, this.markDrawWhatsappDelivered);
    }
  }

  private async notifyQuestionParticipant(
    group: SecretSantaGroup,
    participant: SecretSantaParticipant,
    isAnswer: boolean,
    message: string,
  ): Promise<void> {
    const groupUrl = this.participantAccessUrl(group, participant);
    const recipient = await this.resolveNotificationRecipient(participant);
    if (recipient) {
      try {
        await this.mail.sendSecretSantaQuestion(recipient, {
          groupName: group.name,
          isAnswer,
          message,
          groupUrl,
        });
      } catch (err) {
        this.logger.warn(`Falha ao notificar pergunta anônima: ${(err as Error).message}`);
      }
    }
    if (participant.whatsappOptInAt && participant.whatsappChatId && this.waha.isEnabled()) {
      const title = isAnswer
        ? `💬 *Seu amigo secreto respondeu em "${group.name}"!*`
        : `❓ *Nova pergunta anônima em "${group.name}"!*`;
      const msg = `${title}\nOi, ${participant.displayName}!\n\n"${message}"\n\nAcesse seu papelzin:\n${groupUrl}`;
      await this.waha.sendText(participant.whatsappChatId, msg);
    }
  }

  private async resolveNotificationRecipient(
    p: SecretSantaParticipant,
  ): Promise<{ name: string; email: string; locale?: string | null } | null> {
    if (p.userId) {
      const user = await this.users.findById(p.userId);
      if (user?.isActive) {
        return { name: p.displayName, email: user.email, locale: user.locale };
      }
    }
    if (p.contactEmail) {
      return { name: p.displayName, email: p.contactEmail };
    }
    return null;
  }

  private participantAccessUrl(group: SecretSantaGroup, p: SecretSantaParticipant): string {
    if (p.userId) return `${this.frontendUrl}/groups/${group.id}`;
    if (p.accessTokenEncrypted) {
      const raw = this.encryption.decrypt(p.accessTokenEncrypted);
      return `${this.frontendUrl}/p/${encodeURIComponent(raw)}`;
    }
    return `${this.frontendUrl}/c/${group.inviteCode}`;
  }

  private async resetDrawState(groupId: string): Promise<void> {
    await this.participants.update(
      { groupId },
      { assignedToId: null, revealedAt: null, giftBought: false, drawWhatsappSentAt: null },
    );
  }

  private async listExclusions(groupId: string): Promise<ExclusionDto[]> {
    const [exclusions, participants] = await Promise.all([
      this.exclusions.find({ where: { groupId }, order: { createdAt: 'ASC' } }),
      this.participants.find({ where: { groupId } }),
    ]);
    const names = new Map(participants.map((p) => [p.id, p.displayName]));
    return exclusions.map((e) => ExclusionDto.from(e, names));
  }

  private async findGroupOrThrow(groupId: string): Promise<SecretSantaGroup> {
    const group = await this.groups.findOne({ where: { id: groupId } });
    if (!group) throw new NotFoundException(i18nKey('secretSanta.groupNotFound'));
    return group;
  }

  private async requireOwner(groupId: string, userId: string): Promise<SecretSantaGroup> {
    const group = await this.findGroupOrThrow(groupId);
    if (group.ownerId !== userId) {
      throw new ForbiddenException(i18nKey('secretSanta.organizerOnly'));
    }
    return group;
  }

  private async requireMyParticipant(
    groupId: string,
    userId: string,
  ): Promise<SecretSantaParticipant> {
    const p = await this.participants.findOne({ where: { groupId, userId } });
    if (!p) throw new ForbiddenException(i18nKey('secretSanta.notMember'));
    return p;
  }

  private async findParticipantOrThrow(
    groupId: string,
    participantId: string,
  ): Promise<SecretSantaParticipant> {
    const p = await this.participants.findOne({ where: { id: participantId, groupId } });
    if (!p) throw new NotFoundException(i18nKey('secretSanta.participantNotFound'));
    return p;
  }

  private async findByInviteCodeOrThrow(code: string): Promise<SecretSantaGroup> {
    const group = await this.groups.findOne({ where: { inviteCode: code } });
    if (!group) throw new NotFoundException(i18nKey('secretSanta.invalidInviteCode'));
    return group;
  }

  private async findByGuestTokenOrThrow(token: string): Promise<SecretSantaParticipant> {
    const hash = sha256(token);
    const active = await this.participants.findOne({ where: { accessTokenHash: hash } });
    if (active) return active;

    throw new NotFoundException(i18nKey('secretSanta.invalidGuestToken'));
  }

  private async requireActiveGuest(token: string): Promise<SecretSantaParticipant> {
    const participant = await this.findByGuestTokenOrThrow(token);
    if (participant.claimStatus === 'unclaimed') {
      participant.claimStatus = 'claimed';
      await this.participants.save(participant);
    }
    return participant;
  }

  private async requireUnlockedGuest(
    token: string,
    pinSessionToken?: string,
  ): Promise<SecretSantaParticipant> {
    const participant = await this.requireActiveGuest(token);
    if (participant.pinHash) {
      const ok = await this.isValidPinSession(participant.id, pinSessionToken);
      if (!ok) throw new UnauthorizedException(i18nKey('secretSanta.pinRequired'));
    }
    return participant;
  }

  private async signPinSession(participantId: string): Promise<string> {
    const payload: GuestPinPayload = { sub: participantId, purpose: 'secret-santa-pin' };
    return this.jwt.signAsync(payload, { secret: this.pinSecret(), expiresIn: 86_400 });
  }

  private async isValidPinSession(
    participantId: string,
    token: string | undefined,
  ): Promise<boolean> {
    if (!token) return false;
    try {
      const payload = await this.jwt.verifyAsync<GuestPinPayload>(token, {
        secret: this.pinSecret(),
      });
      return payload.purpose === 'secret-santa-pin' && payload.sub === participantId;
    } catch {
      return false;
    }
  }

  private pinSecret(): string {
    return deriveSecret(this.config.getOrThrow<string>('jwt.secret'), 'secret-santa-pin');
  }

  private validateBudget(min: number | null | undefined, max: number | null | undefined): void {
    if (min != null && max != null && min > max) {
      throw new BadRequestException(i18nKey('secretSanta.invalidBudgetRange'));
    }
  }

  private mergePreferences(
    current: GiftPreferences | null,
    incoming: GiftPreferences,
  ): GiftPreferences {
    const merged: GiftPreferences = { ...(current ?? {}) };
    for (const [key, value] of Object.entries(incoming) as [
      keyof GiftPreferences,
      string | null | undefined,
    ][]) {
      if (value !== undefined) merged[key] = value;
    }
    return merged;
  }

  private get frontendUrl(): string {
    return this.config.get<string>('app.frontendUrl', '');
  }
}
