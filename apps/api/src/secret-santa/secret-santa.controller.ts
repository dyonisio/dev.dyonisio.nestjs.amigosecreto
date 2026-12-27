import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiErrors } from '../common/decorators/api-error.decorator';
import { Auth } from '../common/decorators/auth.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { UuidParam } from '../common/pipes/uuid-param.pipe';
import { User } from '../users/entities/user.entity';
import {
  AddParticipantsBatchDto,
  AnswerQuestionDto,
  ClaimParticipantDto,
  CreateExclusionDto,
  CreateGroupDto,
  CreateQuestionDto,
  DrawGroupDto,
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
  MyParticipantDto,
  ParticipantInviteLinkDto,
  ParticipantSummaryDto,
  QuestionsListDto,
  SecretSantaQuestionDto,
  TestWhatsappResultDto,
  WhatsappNotifyResultDto,
  WhatsappOptInDto,
} from './dto/secret-santa-response.dto';
import { SecretSantaService } from './secret-santa.service';

@ApiTags('Secret Santa')
@ApiBearerAuth()
@Auth()
@Controller('secret-santa')
export class SecretSantaController {
  constructor(private readonly service: SecretSantaService) {}

  @Get('groups')
  @ApiOperation({ summary: 'List groups the current user organizes or participates in' })
  @ApiOkResponse({ type: [GroupSummaryDto] })
  listGroups(@CurrentUser('id') userId: string): Promise<GroupSummaryDto[]> {
    return this.service.listGroups(userId);
  }

  @Post('groups')
  @ApiOperation({ summary: 'Create a new Secret Santa / Amigo Havaiana group' })
  @ApiCreatedResponse({ type: GroupDetailDto })
  @ApiErrors([400, 'Validation failed or invalid budget range'])
  createGroup(@CurrentUser() user: User, @Body() dto: CreateGroupDto): Promise<GroupDetailDto> {
    return this.service.createGroup(user, dto);
  }

  @Get('groups/:id')
  @ApiOperation({ summary: 'Get group details, participants, and own draw status' })
  @ApiOkResponse({ type: GroupDetailDto })
  @ApiErrors([403, 'Not a member'], [404, 'Group not found'])
  getGroup(
    @Param('id', UuidParam) id: string,
    @CurrentUser('id') userId: string,
  ): Promise<GroupDetailDto> {
    return this.service.getGroupDetail(id, userId);
  }

  @Patch('groups/:id')
  @ApiOperation({ summary: 'Update group settings (organizer only)' })
  @ApiOkResponse({ type: GroupDetailDto })
  @ApiErrors([400, 'Invalid update'], [403, 'Organizer only'], [404, 'Group not found'])
  updateGroup(
    @Param('id', UuidParam) id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateGroupDto,
  ): Promise<GroupDetailDto> {
    return this.service.updateGroup(id, userId, dto);
  }

  @Post('groups/:id/duplicate')
  @ApiOperation({
    summary:
      'Duplicate a group with its participants, gift preferences, families and restrictions (organizer only)',
  })
  @ApiCreatedResponse({ type: GroupDetailDto })
  @ApiErrors([403, 'Organizer only'], [404, 'Group not found'])
  duplicateGroup(
    @Param('id', UuidParam) id: string,
    @CurrentUser() user: User,
  ): Promise<GroupDetailDto> {
    return this.service.duplicateGroup(id, user);
  }

  @Delete('groups/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a group (organizer only)' })
  @ApiNoContentResponse()
  @ApiErrors([403, 'Organizer only'], [404, 'Group not found'])
  deleteGroup(
    @Param('id', UuidParam) id: string,
    @CurrentUser('id') userId: string,
  ): Promise<void> {
    return this.service.deleteGroup(id, userId);
  }

  @Post('groups/:id/participants')
  @ApiOperation({ summary: 'Add one or more manual participants to the group (organizer only)' })
  @ApiCreatedResponse({ type: [ParticipantSummaryDto] })
  @ApiErrors([400, 'Validation failed'], [403, 'Organizer only'], [404, 'Group not found'])
  addParticipants(
    @Param('id', UuidParam) id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: AddParticipantsBatchDto,
  ): Promise<ParticipantSummaryDto[]> {
    return this.service.addParticipants(id, userId, dto.participants);
  }

  @Patch('groups/:id/participants/:pid')
  @ApiOperation({
    summary: 'Update a participant name, email, or gift preferences (organizer only)',
  })
  @ApiOkResponse({ type: ParticipantSummaryDto })
  @ApiErrors([403, 'Organizer only'], [404, 'Participant not found'])
  updateParticipant(
    @Param('id', UuidParam) id: string,
    @Param('pid', UuidParam) pid: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateParticipantDto,
  ): Promise<ParticipantSummaryDto> {
    return this.service.updateParticipant(id, pid, userId, dto);
  }

  @Delete('groups/:id/participants/:pid')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a participant before the draw (organizer only)' })
  @ApiNoContentResponse()
  @ApiErrors([400, 'Group already drawn'], [403, 'Organizer only'], [404, 'Participant not found'])
  removeParticipant(
    @Param('id', UuidParam) id: string,
    @Param('pid', UuidParam) pid: string,
    @CurrentUser('id') userId: string,
  ): Promise<void> {
    return this.service.removeParticipant(id, pid, userId);
  }

  @Get('groups/:id/participants/:pid/invite-link')
  @ApiOperation({
    summary: 'Get the personal secret link for a manual participant (organizer only)',
  })
  @ApiOkResponse({ type: ParticipantInviteLinkDto })
  @ApiErrors([403, 'Organizer only'], [404, 'Participant not found'])
  getParticipantInviteLink(
    @Param('id', UuidParam) id: string,
    @Param('pid', UuidParam) pid: string,
    @CurrentUser('id') userId: string,
  ): Promise<ParticipantInviteLinkDto> {
    return this.service.getParticipantInviteLink(id, pid, userId);
  }

  @Post('groups/:id/participants/:pid/rotate-link')
  @ApiOperation({
    summary: 'Regenerate a participant personal link and clear any PIN (organizer only)',
  })
  @ApiOkResponse({ type: ParticipantInviteLinkDto })
  @ApiErrors([403, 'Organizer only'], [404, 'Participant not found'], [409, 'Already linked'])
  rotateParticipantLink(
    @Param('id', UuidParam) id: string,
    @Param('pid', UuidParam) pid: string,
    @CurrentUser('id') userId: string,
  ): Promise<ParticipantInviteLinkDto> {
    return this.service.rotateParticipantLink(id, pid, userId);
  }

  @Post('groups/:id/participants/:pid/release-claim')
  @ApiOperation({
    summary:
      'Release a claimed participant name back to unclaimed and rotate link (organizer only)',
  })
  @ApiOkResponse({ type: ParticipantSummaryDto })
  @ApiErrors([403, 'Organizer only'], [404, 'Participant not found'])
  releaseClaim(
    @Param('id', UuidParam) id: string,
    @Param('pid', UuidParam) pid: string,
    @CurrentUser('id') userId: string,
  ): Promise<ParticipantSummaryDto> {
    return this.service.releaseClaim(id, pid, userId);
  }

  @Post('groups/:id/families')
  @ApiOperation({
    summary: 'Save a family group so its members never draw each other (organizer only)',
  })
  @ApiCreatedResponse({ type: [FamilyGroupDto] })
  @ApiErrors([400, 'Invalid family group'], [403, 'Organizer only'], [404, 'Participant not found'])
  addFamilyGroup(
    @Param('id', UuidParam) id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: SaveFamilyGroupDto,
  ): Promise<FamilyGroupDto[]> {
    return this.service.addFamilyGroup(id, userId, dto);
  }

  @Patch('groups/:id/families/:fid')
  @ApiOperation({ summary: 'Update a saved family group (organizer only)' })
  @ApiOkResponse({ type: [FamilyGroupDto] })
  @ApiErrors([400, 'Invalid family group'], [403, 'Organizer only'], [404, 'Family not found'])
  updateFamilyGroup(
    @Param('id', UuidParam) id: string,
    @Param('fid', UuidParam) fid: string,
    @CurrentUser('id') userId: string,
    @Body() dto: SaveFamilyGroupDto,
  ): Promise<FamilyGroupDto[]> {
    return this.service.updateFamilyGroup(id, fid, userId, dto);
  }

  @Delete('groups/:id/families/:fid')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a saved family group (organizer only)' })
  @ApiNoContentResponse()
  @ApiErrors([403, 'Organizer only'], [404, 'Family not found'])
  removeFamilyGroup(
    @Param('id', UuidParam) id: string,
    @Param('fid', UuidParam) fid: string,
    @CurrentUser('id') userId: string,
  ): Promise<void> {
    return this.service.removeFamilyGroup(id, fid, userId);
  }

  @Post('groups/:id/exclusions')
  @ApiOperation({ summary: 'Add a draw restriction between two participants (organizer only)' })
  @ApiCreatedResponse({ type: [ExclusionDto] })
  @ApiErrors([400, 'Invalid exclusion'], [403, 'Organizer only'], [404, 'Participant not found'])
  addExclusion(
    @Param('id', UuidParam) id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateExclusionDto,
  ): Promise<ExclusionDto[]> {
    return this.service.addExclusion(id, userId, dto);
  }

  @Delete('groups/:id/exclusions/:eid')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a draw restriction (organizer only)' })
  @ApiNoContentResponse()
  @ApiErrors([403, 'Organizer only'], [404, 'Restriction not found'])
  removeExclusion(
    @Param('id', UuidParam) id: string,
    @Param('eid', UuidParam) eid: string,
    @CurrentUser('id') userId: string,
  ): Promise<void> {
    return this.service.removeExclusion(id, eid, userId);
  }

  @Post('groups/:id/draw')
  @ApiOperation({ summary: 'Run the Secret Santa draw for the group (organizer only)' })
  @ApiOkResponse({ type: GroupDetailDto })
  @ApiErrors([400, 'Draw constraints failed'], [403, 'Organizer only'])
  drawGroup(
    @Param('id', UuidParam) id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: DrawGroupDto,
  ): Promise<GroupDetailDto> {
    return this.service.drawGroup(id, userId, dto);
  }

  @Post('groups/:id/redraw')
  @ApiOperation({ summary: 'Re-run the Secret Santa draw and reset reveals (organizer only)' })
  @ApiOkResponse({ type: GroupDetailDto })
  @ApiErrors([400, 'Draw constraints failed'], [403, 'Organizer only'])
  redrawGroup(
    @Param('id', UuidParam) id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: DrawGroupDto,
  ): Promise<GroupDetailDto> {
    return this.service.redrawGroup(id, userId, dto);
  }

  @Patch('groups/:id/my-preferences')
  @ApiOperation({ summary: 'Update own gift preferences (shoe size, style, colors, notes)' })
  @ApiOkResponse({ type: MyParticipantDto })
  @ApiErrors([403, 'Not a member'], [404, 'Group not found'])
  updateMyPreferences(
    @Param('id', UuidParam) id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateMyPreferencesDto,
  ): Promise<MyParticipantDto> {
    return this.service.updateMyPreferences(id, userId, dto);
  }

  @Post('groups/:id/reveal')
  @ApiOperation({ summary: 'Draw/reveal who the current user got in this group' })
  @ApiOkResponse({ type: MyParticipantDto })
  @ApiErrors([400, 'Group not drawn yet'], [403, 'Not a member'])
  revealMyAssignment(
    @Param('id', UuidParam) id: string,
    @CurrentUser('id') userId: string,
  ): Promise<MyParticipantDto> {
    return this.service.revealMyAssignment(id, userId);
  }

  @Patch('groups/:id/my-gift-status')
  @ApiOperation({ summary: 'Toggle whether the current user has bought the gift' })
  @ApiOkResponse({ type: MyParticipantDto })
  @ApiErrors([400, 'Group not drawn yet'], [403, 'Not a member'])
  updateMyGiftStatus(
    @Param('id', UuidParam) id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateGiftStatusDto,
  ): Promise<MyParticipantDto> {
    return this.service.updateMyGiftStatus(id, userId, dto);
  }

  @Get('groups/:id/questions')
  @ApiOperation({
    summary: 'List anonymous questions sent to target and received from secret friend',
  })
  @ApiOkResponse({ type: QuestionsListDto })
  listMyQuestions(
    @Param('id', UuidParam) id: string,
    @CurrentUser('id') userId: string,
  ): Promise<QuestionsListDto> {
    return this.service.listMyQuestions(id, userId);
  }

  @Post('groups/:id/questions')
  @ApiOperation({ summary: 'Send an anonymous question to the person you drew' })
  @ApiCreatedResponse({ type: SecretSantaQuestionDto })
  @ApiErrors([400, 'Must reveal first'], [403, 'Not a member'])
  askMyTarget(
    @Param('id', UuidParam) id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateQuestionDto,
  ): Promise<SecretSantaQuestionDto> {
    return this.service.askMyAssignedTarget(id, userId, dto);
  }

  @Post('groups/:id/questions/:qid/answer')
  @ApiOperation({ summary: 'Answer an anonymous question received from your secret friend' })
  @ApiOkResponse({ type: SecretSantaQuestionDto })
  @ApiErrors([404, 'Question not found'], [409, 'Already answered'])
  answerMyQuestion(
    @Param('id', UuidParam) id: string,
    @Param('qid', UuidParam) qid: string,
    @CurrentUser('id') userId: string,
    @Body() dto: AnswerQuestionDto,
  ): Promise<SecretSantaQuestionDto> {
    return this.service.answerMyQuestion(id, qid, userId, dto);
  }

  @Post('groups/:id/whatsapp/opt-in')
  @ApiOperation({
    summary: 'Generate a WhatsApp opt-in code and wa.me link for the current signed-in participant',
  })
  @ApiOkResponse({ type: WhatsappOptInDto })
  @ApiErrors([403, 'Not a member'], [404, 'Group not found'])
  requestMyWhatsappOptIn(
    @Param('id', UuidParam) id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: RequestWhatsappOptInDto,
  ): Promise<WhatsappOptInDto> {
    return this.service.requestMyWhatsappOptIn(id, userId, dto);
  }

  @Post('groups/:id/whatsapp/notify')
  @ApiOperation({
    summary:
      'Send a WhatsApp bot notification to all opted-in participants in this group (organizer only)',
  })
  @ApiOkResponse({ type: WhatsappNotifyResultDto })
  @ApiErrors([400, 'WhatsApp bot disabled'], [403, 'Organizer only'], [404, 'Group not found'])
  notifyOptedInWhatsapp(
    @Param('id', UuidParam) id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: NotifyWhatsappGroupDto,
  ): Promise<WhatsappNotifyResultDto> {
    return this.service.notifyOptedInWhatsapp(id, userId, dto);
  }

  @Post('groups/:id/participants/:pid/whatsapp/force-activate')
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary:
      'Force-activate WhatsApp notifications for a participant without prior opt-in message (admin only)',
  })
  @ApiBody({ type: RequestWhatsappOptInDto, required: false })
  @ApiOkResponse({ type: ParticipantSummaryDto })
  @ApiErrors(
    [400, 'Invalid or not-found WhatsApp number'],
    [403, 'Admin only'],
    [404, 'Group or participant not found'],
  )
  forceActivateWhatsapp(
    @Param('id', UuidParam) id: string,
    @Param('pid', UuidParam) pid: string,
    @CurrentUser('id') userId: string,
    @Body() dto?: RequestWhatsappOptInDto,
  ): Promise<ParticipantSummaryDto> {
    return this.service.forceActivateWhatsapp(id, pid, userId, dto ?? {});
  }

  @Post('groups/:id/participants/:pid/whatsapp/resend-draw')
  @ApiOperation({
    summary:
      'Immediately resend the drawn Secret Santa result via WhatsApp to a single opted-in participant without revealing it in the response (organizer only)',
  })
  @ApiOkResponse({ type: TestWhatsappResultDto })
  @ApiErrors(
    [400, 'Group not drawn, bot disabled, or participant without active WhatsApp'],
    [403, 'Organizer only'],
    [404, 'Group or participant not found'],
  )
  resendDrawnWhatsapp(
    @Param('id', UuidParam) id: string,
    @Param('pid', UuidParam) pid: string,
    @CurrentUser('id') userId: string,
  ): Promise<TestWhatsappResultDto> {
    return this.service.resendDrawnWhatsapp(id, pid, userId);
  }

  @Post('groups/:id/whatsapp/resend-draw-pending')
  @ApiOperation({
    summary:
      'Resend the drawn Secret Santa result via WhatsApp only to opted-in participants who have not received it yet (organizer only)',
  })
  @ApiOkResponse({ type: WhatsappNotifyResultDto })
  @ApiErrors(
    [400, 'Group not drawn or WhatsApp bot disabled'],
    [403, 'Organizer only'],
    [404, 'Group not found'],
  )
  resendPendingDrawWhatsapp(
    @Param('id', UuidParam) id: string,
    @CurrentUser('id') userId: string,
  ): Promise<WhatsappNotifyResultDto> {
    return this.service.resendPendingDrawWhatsapp(id, userId);
  }

  @Post('admin/whatsapp/test')
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: 'Send a direct test message via WAHA to any phone number (admin only)',
  })
  @ApiOkResponse({ type: TestWhatsappResultDto })
  @ApiErrors([400, 'Bot disabled or invalid/not-found phone number'], [403, 'Admin only'])
  sendAdminTestWhatsapp(@Body() dto: TestWhatsappMessageDto): Promise<TestWhatsappResultDto> {
    return this.service.sendAdminTestWhatsapp(dto);
  }

  @Post('invite/:code/claim/:pid')
  @ApiOperation({ summary: 'Claim a manual participant as the signed-in user ("That is me!")' })
  @ApiBody({ type: ClaimParticipantDto, required: false })
  @ApiOkResponse({ type: ClaimResultDto })
  @ApiErrors([404, 'Invite or participant not found'], [409, 'Already claimed or participating'])
  claimAsUser(
    @Param('code') code: string,
    @Param('pid', UuidParam) pid: string,
    @CurrentUser() user: User,
  ): Promise<ClaimResultDto> {
    return this.service.claimAsUser(code, pid, user);
  }

  @Post('invite/:code/join')
  @ApiOperation({ summary: 'Join a group as a new signed-in participant via invite link' })
  @ApiCreatedResponse({ type: ClaimResultDto })
  @ApiErrors([400, 'Already drawn'], [403, 'Self join disabled'], [409, 'Already participating'])
  joinAsUser(
    @Param('code') code: string,
    @CurrentUser() user: User,
    @Body() dto: JoinGroupDto,
  ): Promise<ClaimResultDto> {
    return this.service.joinAsUser(code, user, dto);
  }

  @Post('guest/:token/link-account')
  @ApiHeader({ name: 'x-guest-pin-token', required: false })
  @ApiOperation({ summary: 'Permanently link a guest participant token to the signed-in account' })
  @ApiOkResponse({ type: GroupDetailDto })
  @ApiErrors([401, 'PIN required'], [404, 'Invalid token'], [409, 'Already linked'])
  linkGuestToAccount(
    @Param('token') token: string,
    @CurrentUser() user: User,
    @Headers('x-guest-pin-token') pinSessionToken?: string,
  ): Promise<GroupDetailDto> {
    return this.service.linkGuestToAccount(token, user, pinSessionToken);
  }
}
