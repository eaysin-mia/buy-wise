import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  type CursorPaginationQueryDto,
  CursorPaginationQuerySchema,
  ObjectIdStringSchema,
} from '@buywise/dtos';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import {
  type CancelResearchActionDto,
  CancelResearchActionSchema,
  type ConfirmResearchActionDto,
  type ConfirmResearchActionResponseDto,
  ConfirmResearchActionSchema,
  type CreateResearchDto,
  type CreateResearchMessageDto,
  CreateResearchMessageSchema,
  type CreateResearchResponseDto,
  CreateResearchSchema,
  IdempotencyKeyHeaderSchema,
  type PaginatedResearchMessagesDto,
  type PaginatedResearchSessionsDto,
  type PostResearchMessageResponseDto,
  type ResearchMessageDto,
  type ResearchReportDto,
  type ResearchSessionDto,
  type ShareResearchResponseDto,
  ShareTokenParamSchema,
  type SubmitClarificationDto,
  SubmitClarificationSchema,
  type SubmitResearchFeedbackDto,
  SubmitResearchFeedbackSchema,
  type UpdateResearchDto,
  UpdateResearchSchema,
} from '@buywise/dtos/research';
import { Public, Session } from '#infra/auth/auth.decorators.js';
import { IdempotencyKey } from '#infra/http/idempotency-key.decorator.js';
import { getRequestId } from '#infra/http/request-id.middleware.js';
import { ResearchActionService } from './application/research-action.service.js';
import { ResearchService } from './application/research.service.js';

@Controller('v1/research')
export class ResearchController {
  private readonly logger = new Logger(ResearchController.name);

  constructor(
    private readonly researchService: ResearchService,
    private readonly researchActionService: ResearchActionService,
  ) {}

  @Get('share/:token')
  @Public()
  getSharedReport(
    @Param('token', { schema: ShareTokenParamSchema }) token: string,
  ): Promise<ResearchReportDto> {
    return this.researchService.getSharedReport(token);
  }

  @Post()
  async createResearch(
    @Session() session: AuthSessionDto | null,
    @IdempotencyKey({ schema: IdempotencyKeyHeaderSchema })
    idempotencyKey: string,
    @Body({ schema: CreateResearchSchema }) body: CreateResearchDto,
    @Req() request: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CreateResearchResponseDto> {
    const requestId = getRequestId(request);
    const startedAt = performance.now();
    let outcome = 'FAILED';
    let sessionId: string | undefined;

    try {
      const result = await this.researchService.createResearch(
        session,
        idempotencyKey,
        body,
        Date.now(),
        requestId,
      );
      sessionId = result.id;
      outcome = result.status ?? 'COMPLETED';
      res.status(result.report ? HttpStatus.OK : HttpStatus.ACCEPTED);
      return result;
    } finally {
      this.logger.log(
        {
          event: 'research_request_completed',
          requestId,
          ...(sessionId ? { sessionId } : {}),
          outcome,
          durationMs: Math.round(performance.now() - startedAt),
        },
        'Research request completed',
      );
    }
  }

  @Get()
  listHistory(
    @Session() session: AuthSessionDto | null,
    @Query({ schema: CursorPaginationQuerySchema })
    query: CursorPaginationQueryDto,
  ): Promise<PaginatedResearchSessionsDto> {
    return this.researchService.listHistory(session, query);
  }

  @Get(':id')
  getSession(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
  ): Promise<ResearchSessionDto> {
    return this.researchService.getSession(session, id);
  }

  @Post(':id/clarify')
  @HttpCode(HttpStatus.ACCEPTED)
  clarifyResearch(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: SubmitClarificationSchema }) body: SubmitClarificationDto,
    @Req() request: Request,
  ): Promise<CreateResearchResponseDto> {
    return this.researchService.clarifyResearch(
      session,
      id,
      body,
      Date.now(),
      getRequestId(request),
    );
  }

  @Post(':id/feedback')
  @HttpCode(HttpStatus.OK)
  submitFeedback(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: SubmitResearchFeedbackSchema })
    body: SubmitResearchFeedbackDto,
  ): Promise<ResearchSessionDto> {
    return this.researchService.submitFeedback(session, id, body);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancelSession(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
  ): Promise<ResearchSessionDto> {
    return this.researchService.cancelSession(session, id);
  }

  @Get(':id/report')
  getReport(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
  ): Promise<ResearchReportDto> {
    return this.researchService.getReport(session, id);
  }

  @Post(':id/regenerate')
  @HttpCode(HttpStatus.ACCEPTED)
  regenerateReport(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Req() request: Request,
  ): Promise<CreateResearchResponseDto> {
    return this.researchService.regenerateReport(
      session,
      id,
      Date.now(),
      getRequestId(request),
    );
  }

  @Get(':id/messages')
  listMessages(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Query({ schema: CursorPaginationQuerySchema })
    query: CursorPaginationQueryDto,
  ): Promise<PaginatedResearchMessagesDto> {
    return this.researchService.listMessages(session, id, query);
  }

  @Post(':id/messages')
  @HttpCode(HttpStatus.CREATED)
  postFollowUpMessage(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: CreateResearchMessageSchema })
    body: CreateResearchMessageDto,
  ): Promise<PostResearchMessageResponseDto> {
    return this.researchService.postFollowUpMessage(session, id, body);
  }

  @Post(':id/messages/stream')
  @HttpCode(HttpStatus.OK)
  async streamFollowUpMessage(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: CreateResearchMessageSchema })
    body: CreateResearchMessageDto,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const controller = new AbortController();
    const onClose = () => controller.abort();
    req.on('close', onClose);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const keepaliveTimer = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': keepalive\n\n');
      }
    }, 3000);

    try {
      const done = await this.researchService.streamFollowUpMessage({
        authSession: session,
        sessionId: id,
        dto: body,
        signal: controller.signal,
        onStatus: (stage) => {
          if (!res.writableEnded) {
            res.write(`data: ${JSON.stringify({ type: 'status', stage })}\n\n`);
          }
        },
        onDelta: (text) => {
          if (!res.writableEnded) {
            res.write(`data: ${JSON.stringify({ type: 'delta', text })}\n\n`);
          }
        },
      });
      if (done && !res.writableEnded) {
        res.write(`data: ${JSON.stringify({ type: 'done', data: done })}\n\n`);
      }
    } catch (error) {
      if (!res.writableEnded) {
        const message =
          error instanceof Error
            ? error.message
            : 'Failed to stream follow-up answer';
        res.write(`data: ${JSON.stringify({ type: 'error', message })}\n\n`);
      }
    } finally {
      clearInterval(keepaliveTimer);
      req.off('close', onClose);
      if (!res.writableEnded) {
        res.end();
      }
    }
  }

  @Post(':id/actions/confirm')
  @HttpCode(HttpStatus.OK)
  confirmAction(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @IdempotencyKey({ schema: IdempotencyKeyHeaderSchema })
    idempotencyKey: string,
    @Body({ schema: ConfirmResearchActionSchema })
    body: ConfirmResearchActionDto,
  ): Promise<ConfirmResearchActionResponseDto> {
    return this.researchActionService.confirmAction({
      authSession: session,
      sessionId: id,
      dto: body,
      idempotencyKey,
    });
  }

  @Post(':id/actions/cancel')
  @HttpCode(HttpStatus.OK)
  cancelAction(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: CancelResearchActionSchema })
    body: CancelResearchActionDto,
  ): Promise<ResearchMessageDto> {
    return this.researchActionService.cancelAction({
      authSession: session,
      sessionId: id,
      dto: body,
    });
  }

  @Post(':id/share')
  @HttpCode(HttpStatus.OK)
  shareSession(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
  ): Promise<ShareResearchResponseDto> {
    return this.researchService.shareSession(session, id);
  }

  @Delete(':id/share')
  @HttpCode(HttpStatus.NO_CONTENT)
  unshareSession(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
  ): Promise<void> {
    return this.researchService.unshareSession(session, id);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  renameSession(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: UpdateResearchSchema }) dto: UpdateResearchDto,
  ): Promise<ResearchSessionDto> {
    return this.researchService.renameSession(session, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteSession(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
  ): Promise<void> {
    return this.researchService.deleteSession(session, id);
  }
}
