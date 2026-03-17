import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { QuizService } from './quiz.service';
import { CreateQuizDto } from './dto/create-quiz.dto';

@Controller('quizzes')
export class QuizController {
  constructor(private readonly quizService: QuizService) {}

  // ─── CRUD ────────────────────────────────────────────────────────

  @Post()
  async create(@Body() dto: CreateQuizDto) {
    // In production, extract hostUserId from JWT via @Request() req
    return this.quizService.create(dto, 'demo-host-id');
  }

  @Get()
  async findAll(@Query('hostUserId') hostUserId?: string) {
    return this.quizService.findAll(hostUserId);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.quizService.findOne(id);
  }

  @Get('room/:code')
  async findByRoomCode(@Param('code') code: string) {
    return this.quizService.findByRoomCode(code);
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() dto: Partial<CreateQuizDto>) {
    return this.quizService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('id') id: string) {
    return this.quizService.delete(id);
  }

  // ─── SESSION LIFECYCLE ────────────────────────────────────────────

  /** Host opens a waiting room — players can now join with the room code */
  @Post(':id/open')
  async openSession(@Param('id') id: string) {
    return this.quizService.openSession(id);
  }

  /** Get final results for a completed session */
  @Get('sessions/:sessionId/results')
  async getResults(@Param('sessionId') sessionId: string) {
    return this.quizService.getSessionResults(sessionId);
  }
}
