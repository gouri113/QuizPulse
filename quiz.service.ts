import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Quiz, QuizStatus } from './entities/quiz.entity';
import { Question } from './entities/question.entity';
import { QuizSession, SessionStatus } from './entities/quiz-session.entity';
import { CreateQuizDto } from './dto/create-quiz.dto';
import { SessionService, LiveSession } from '../session/session.service';
import { v4 as uuid } from 'uuid';

@Injectable()
export class QuizService {
  constructor(
    @InjectRepository(Quiz) private quizRepo: Repository<Quiz>,
    @InjectRepository(Question) private questionRepo: Repository<Question>,
    @InjectRepository(QuizSession) private sessionRepo: Repository<QuizSession>,
    private sessionService: SessionService,
  ) {}

  // ─── CRUD ───────────────────────────────────────────────────────

  async create(dto: CreateQuizDto, hostUserId?: string): Promise<Quiz> {
    const roomCode = this.generateRoomCode();

    const quiz = this.quizRepo.create({
      ...dto,
      hostUserId,
      roomCode,
      questions: dto.questions.map((q, i) =>
        this.questionRepo.create({ ...q, orderIndex: i }),
      ),
    });

    return this.quizRepo.save(quiz);
  }

  async findAll(hostUserId?: string): Promise<Quiz[]> {
    const where = hostUserId ? { hostUserId } : {};
    return this.quizRepo.find({
      where,
      order: { createdAt: 'DESC' },
      relations: ['questions'],
    });
  }

  async findOne(id: string): Promise<Quiz> {
    const quiz = await this.quizRepo.findOne({
      where: { id },
      relations: ['questions'],
    });
    if (!quiz) throw new NotFoundException(`Quiz ${id} not found`);
    // Sort questions by orderIndex
    quiz.questions.sort((a, b) => a.orderIndex - b.orderIndex);
    return quiz;
  }

  async findByRoomCode(roomCode: string): Promise<Quiz> {
    const quiz = await this.quizRepo.findOne({
      where: { roomCode: roomCode.toUpperCase() },
      relations: ['questions'],
    });
    if (!quiz) throw new NotFoundException(`Room ${roomCode} not found`);
    return quiz;
  }

  async update(id: string, dto: Partial<CreateQuizDto>): Promise<Quiz> {
    const quiz = await this.findOne(id);
    Object.assign(quiz, dto);
    return this.quizRepo.save(quiz);
  }

  async delete(id: string): Promise<void> {
    await this.quizRepo.delete(id);
  }

  // ─── SESSION LIFECYCLE ─────────────────────────────────────────

  /**
   * Create a live session in Redis so players can join
   */
  async openSession(quizId: string): Promise<{ sessionId: string; roomCode: string }> {
    const quiz = await this.findOne(quizId);

    if (quiz.questions.length === 0) {
      throw new BadRequestException('Cannot start a quiz with no questions');
    }

    const sessionId = uuid();

    const liveSession: LiveSession = {
      quizId,
      sessionId,
      roomCode: quiz.roomCode,
      status: 'waiting',
      currentQuestionIndex: 0,
      currentQuestionStartedAt: 0,
      players: {},
      answerCount: 0,
    };

    await this.sessionService.createSession(liveSession);

    // Save DB record
    await this.sessionRepo.save({
      id: sessionId,
      quizId,
      status: SessionStatus.WAITING,
    });

    // Mark quiz as active
    await this.quizRepo.update(quizId, { status: QuizStatus.ACTIVE });

    return { sessionId, roomCode: quiz.roomCode };
  }

  /**
   * Persist final session results to PostgreSQL
   */
  async saveSessionResults(
    quizId: string,
    sessionId: string,
    playerResults: Record<string, any>,
  ): Promise<void> {
    await this.sessionRepo.update(sessionId, {
      status: SessionStatus.ENDED,
      playerResults,
      endedAt: new Date(),
    });
    await this.quizRepo.update(quizId, { status: QuizStatus.ENDED });
  }

  async getSessionResults(sessionId: string): Promise<QuizSession> {
    const session = await this.sessionRepo.findOne({ where: { id: sessionId } });
    if (!session) throw new NotFoundException('Session not found');
    return session;
  }

  // ─── HELPERS ────────────────────────────────────────────────────

  private generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from({ length: 6 }, () =>
      chars[Math.floor(Math.random() * chars.length)],
    ).join('');
  }
}
