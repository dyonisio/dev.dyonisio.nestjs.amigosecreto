import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiErrors } from '../common/decorators/api-error.decorator';
import { Public } from '../common/decorators/public.decorator';
import { UuidParam } from '../common/pipes/uuid-param.pipe';
import { AuthRateLimit } from '../rate-limit/auth-rate-limit.decorator';
import {
  AnswerQuestionDto,
  CreateQuestionDto,
  GuestClaimParticipantDto,
  GuestJoinGroupDto,
  GuestLinkEmailDto,
  GuestPinDto,
  RequestWhatsappOptInDto,
  UpdateGiftStatusDto,
  UpdateMyPreferencesDto,
} from './dto/secret-santa.dto';
import {
  ClaimResultDto,
  GuestLinkEmailResultDto,
  GuestPinSessionDto,
  GuestPortalDto,
  MyParticipantDto,
  PublicInviteGroupDto,
  QuestionsListDto,
  SecretSantaQuestionDto,
  WahaWebhookAckDto,
  WhatsappOptInDto,
} from './dto/secret-santa-response.dto';
import { SecretSantaService } from './secret-santa.service';

@ApiTags('Secret Santa (Public & Guest)')
@Public()
@Controller('secret-santa')
export class SecretSantaPublicController {
  constructor(private readonly service: SecretSantaService) {}

  @Get('invite/:code')
  @ApiOperation({ summary: 'View public group invite details and unclaimed manual names' })
  @ApiOkResponse({ type: PublicInviteGroupDto })
  @ApiErrors([404, 'Invalid invite link'])
  getPublicInvite(@Param('code') code: string): Promise<PublicInviteGroupDto> {
    return this.service.getPublicInvite(code);
  }

  @Post('invite/:code/guest-claim/:pid')
  @AuthRateLimit()
  @ApiOperation({ summary: 'Request "That is me!" on a manual name without creating an account' })
  @ApiOkResponse({ type: ClaimResultDto })
  @ApiErrors([404, 'Invite or participant not found'], [409, 'Already claimed'])
  claimAsGuest(
    @Param('code') code: string,
    @Param('pid', UuidParam) pid: string,
    @Body() dto: GuestClaimParticipantDto,
  ): Promise<ClaimResultDto> {
    return this.service.claimAsGuest(code, pid, dto);
  }

  @Post('invite/:code/guest-join')
  @AuthRateLimit()
  @ApiOperation({ summary: 'Join a group without creating an account when self-join is enabled' })
  @ApiCreatedResponse({ type: ClaimResultDto })
  @ApiErrors([400, 'Already drawn'], [403, 'Self join disabled'])
  joinAsGuest(
    @Param('code') code: string,
    @Body() dto: GuestJoinGroupDto,
  ): Promise<ClaimResultDto> {
    return this.service.joinAsGuest(code, dto);
  }

  @Get('guest/:token')
  @ApiHeader({ name: 'x-guest-pin-token', required: false })
  @ApiOperation({ summary: 'Load the personal participant portal by secret link token' })
  @ApiOkResponse({ type: GuestPortalDto })
  @ApiErrors([404, 'Invalid or revoked token'])
  getGuestPortal(
    @Param('token') token: string,
    @Headers('x-guest-pin-token') pinSessionToken?: string,
  ): Promise<GuestPortalDto> {
    return this.service.getGuestPortal(token, pinSessionToken);
  }

  @Post('guest/:token/pin')
  @AuthRateLimit()
  @ApiOperation({ summary: 'Set an optional 4-6 digit PIN to lock this guest link' })
  @ApiOkResponse({ type: GuestPinSessionDto })
  @ApiErrors([403, 'Claim pending'], [404, 'Invalid token'], [409, 'PIN already set'])
  setGuestPin(
    @Param('token') token: string,
    @Body() dto: GuestPinDto,
  ): Promise<GuestPinSessionDto> {
    return this.service.setGuestPin(token, dto.pin);
  }

  @Post('guest/:token/pin/verify')
  @AuthRateLimit()
  @ApiOperation({ summary: 'Verify PIN and obtain a session token for this guest portal' })
  @ApiOkResponse({ type: GuestPinSessionDto })
  @ApiErrors([401, 'Invalid PIN'], [404, 'Invalid token'])
  verifyGuestPin(
    @Param('token') token: string,
    @Body() dto: GuestPinDto,
  ): Promise<GuestPinSessionDto> {
    return this.service.verifyGuestPin(token, dto.pin);
  }

  @Patch('guest/:token/preferences')
  @ApiHeader({ name: 'x-guest-pin-token', required: false })
  @ApiOperation({ summary: 'Update guest gift preferences (shoe size, style, colors, notes)' })
  @ApiOkResponse({ type: MyParticipantDto })
  @ApiErrors([401, 'PIN required'], [404, 'Invalid token'])
  updateGuestPreferences(
    @Param('token') token: string,
    @Body() dto: UpdateMyPreferencesDto,
    @Headers('x-guest-pin-token') pinSessionToken?: string,
  ): Promise<MyParticipantDto> {
    return this.service.updateGuestPreferences(token, dto, pinSessionToken);
  }

  @Post('guest/:token/reveal')
  @ApiHeader({ name: 'x-guest-pin-token', required: false })
  @ApiOperation({ summary: 'Draw/reveal who this guest participant got' })
  @ApiOkResponse({ type: MyParticipantDto })
  @ApiErrors([400, 'Group not drawn yet'], [401, 'PIN required'], [404, 'Invalid token'])
  revealGuestAssignment(
    @Param('token') token: string,
    @Headers('x-guest-pin-token') pinSessionToken?: string,
  ): Promise<MyParticipantDto> {
    return this.service.revealGuestAssignment(token, pinSessionToken);
  }

  @Patch('guest/:token/gift-status')
  @ApiHeader({ name: 'x-guest-pin-token', required: false })
  @ApiOperation({ summary: 'Toggle whether the guest participant has bought the gift' })
  @ApiOkResponse({ type: MyParticipantDto })
  @ApiErrors([400, 'Group not drawn yet'], [401, 'PIN required'])
  updateGuestGiftStatus(
    @Param('token') token: string,
    @Body() dto: UpdateGiftStatusDto,
    @Headers('x-guest-pin-token') pinSessionToken?: string,
  ): Promise<MyParticipantDto> {
    return this.service.updateGuestGiftStatus(token, dto, pinSessionToken);
  }

  @Get('guest/:token/questions')
  @ApiHeader({ name: 'x-guest-pin-token', required: false })
  @ApiOperation({ summary: 'List anonymous questions for this guest participant' })
  @ApiOkResponse({ type: QuestionsListDto })
  listGuestQuestions(
    @Param('token') token: string,
    @Headers('x-guest-pin-token') pinSessionToken?: string,
  ): Promise<QuestionsListDto> {
    return this.service.listGuestQuestions(token, pinSessionToken);
  }

  @Post('guest/:token/questions')
  @ApiHeader({ name: 'x-guest-pin-token', required: false })
  @ApiOperation({ summary: 'Send an anonymous question to the person this guest drew' })
  @ApiCreatedResponse({ type: SecretSantaQuestionDto })
  @ApiErrors([400, 'Must reveal first'], [401, 'PIN required'])
  askGuestTarget(
    @Param('token') token: string,
    @Body() dto: CreateQuestionDto,
    @Headers('x-guest-pin-token') pinSessionToken?: string,
  ): Promise<SecretSantaQuestionDto> {
    return this.service.askGuestTarget(token, dto, pinSessionToken);
  }

  @Post('guest/:token/questions/:qid/answer')
  @ApiHeader({ name: 'x-guest-pin-token', required: false })
  @ApiOperation({ summary: 'Answer an anonymous question as a guest participant' })
  @ApiOkResponse({ type: SecretSantaQuestionDto })
  @ApiErrors([401, 'PIN required'], [404, 'Question not found'], [409, 'Already answered'])
  answerGuestQuestion(
    @Param('token') token: string,
    @Param('qid', UuidParam) qid: string,
    @Body() dto: AnswerQuestionDto,
    @Headers('x-guest-pin-token') pinSessionToken?: string,
  ): Promise<SecretSantaQuestionDto> {
    return this.service.answerGuestQuestion(token, qid, dto, pinSessionToken);
  }

  @Post('guest/:token/link-email')
  @AuthRateLimit()
  @ApiHeader({ name: 'x-guest-pin-token', required: false })
  @ApiOperation({ summary: 'Save email for notifications and send an account-linking email' })
  @ApiOkResponse({ type: GuestLinkEmailResultDto })
  @ApiErrors([401, 'PIN required'], [404, 'Invalid token'])
  linkGuestEmail(
    @Param('token') token: string,
    @Body() dto: GuestLinkEmailDto,
    @Headers('x-guest-pin-token') pinSessionToken?: string,
  ): Promise<GuestLinkEmailResultDto> {
    return this.service.linkGuestEmail(token, dto, pinSessionToken);
  }

  @Post('guest/:token/whatsapp/opt-in')
  @AuthRateLimit()
  @ApiHeader({ name: 'x-guest-pin-token', required: false })
  @ApiOperation({
    summary: 'Generate a WhatsApp opt-in code and wa.me link for this guest participant',
  })
  @ApiOkResponse({ type: WhatsappOptInDto })
  @ApiErrors([401, 'PIN required'], [404, 'Invalid token'])
  requestGuestWhatsappOptIn(
    @Param('token') token: string,
    @Body() dto: RequestWhatsappOptInDto,
    @Headers('x-guest-pin-token') pinSessionToken?: string,
  ): Promise<WhatsappOptInDto> {
    return this.service.requestGuestWhatsappOptIn(token, dto, pinSessionToken);
  }

  @Post('whatsapp/webhook')
  @HttpCode(HttpStatus.OK)
  @ApiHeader({ name: 'x-waha-webhook-secret', required: false })
  @ApiOperation({
    summary: 'Receive incoming WAHA message webhooks to confirm participant WhatsApp opt-in codes',
  })
  @ApiOkResponse({ type: WahaWebhookAckDto })
  @ApiErrors([401, 'Invalid webhook secret'])
  handleWahaWebhook(
    @Body() body: Record<string, unknown>,
    @Query('secret') querySecret?: string,
    @Headers('x-waha-webhook-secret') headerSecret?: string,
  ): Promise<WahaWebhookAckDto> {
    return this.service.handleWahaWebhook(body, headerSecret ?? querySecret);
  }
}
