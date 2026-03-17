import {
  WebSocketGateway,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger, UseGuards } from '@nestjs/common';
import { SessionService, LivePlayer } from '../session/session.service';
import { ScoreService } from '../score/score.service';
import { QuizService } from './quiz.service';
import { JoinQuizDto, SubmitAnswerDto } from './dto/submit-answer.dto';
import { ScoringMode } from './entities/quiz.entity';
import { QuestionType } from './entities/question.entity';
import { v4 as uuid } from 'uuid';

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGIN || 'http://localhost:4200',
    credentials: true,
  },
  namespace: '/quiz',
})
export class QuizGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer() server: Server;
  private readonly logger = new Logger(QuizGateway.name);

  // Map: socketId → { quizId, playerId }  (for disconnect cleanup)
  private socketMap = new Map<string, { quizId: string; playerId: string }>();

  constructor(
    private sessionService: SessionService,
    private scoreService: ScoreService,
    private quizService: QuizService,
  ) {}

  afterInit() {
    this.logger.log('⚡ WebSocket Gateway initialised');
  }

  handleConnection(client: Socket) {
    this.logger.debug(`Client connected: ${client.id}`);
  }

  async handleDisconnect(client: Socket) {
    const meta = this.socketMap.get(client.id);
    if (meta) {
      await this.sessionService.removePlayer(meta.quizId, meta.playerId);
      this.socketMap.delete(client.id);
      // Notify room that player left
      this.server.to(meta.quizId).emit('player_left', { playerId: meta.playerId });
      this.logger.debug(`Player ${meta.playerId} disconnected`);
    }
  }

  // ─── JOIN QUIZ ───────────────────────────────────────────────────

  @SubscribeMessage('join_quiz')
  async handleJoinQuiz(
    @MessageBody() dto: JoinQuizDto,
    @ConnectedSocket() client: Socket,
  ) {
    try {
      // Find session by room code
      const session = await this.sessionService.getSessionByRoomCode(
        dto.roomCode.toUpperCase(),
      );
      if (!session) {
        return client.emit('error', { message: 'Room not found' });
      }
      if (session.status === 'ended') {
        return client.emit('error', { message: 'Quiz has ended' });
      }

      const playerId = dto.userId || uuid();
      const player: LivePlayer = {
        id: playerId,
        name: dto.playerName,
        socketId: client.id,
        score: 0,
        streak: 0,
        answeredCurrentQuestion: false,
        lastAnswerCorrect: false,
      };

      await this.sessionService.addPlayer(session.quizId, player);

      // Join the Socket.io room
      client.join(session.quizId);
      this.socketMap.set(client.id, { quizId: session.quizId, playerId });

      // Get quiz details (for client to render questions)
      const quiz = await this.quizService.findOne(session.quizId);

      // Send current state to the joining player
      client.emit('quiz_joined', {
        playerId,
        quizId: session.quizId,
        sessionStatus: session.status,
        currentQuestionIndex: session.currentQuestionIndex,
        quiz: {
          title: quiz.title,
          totalQuestions: quiz.questions.length,
        },
      });

      // Tell everyone else a new player joined
      client.to(session.quizId).emit('player_joined', {
        name: dto.playerName,
        playerCount: Object.keys(session.players).length + 1,
      });

      this.logger.debug(`${dto.playerName} joined quiz ${session.quizId}`);
    } catch (err) {
      this.logger.error(err);
      client.emit('error', { message: 'Failed to join quiz' });
    }
  }

  // ─── SUBMIT ANSWER ───────────────────────────────────────────────

  @SubscribeMessage('submit_answer')
  async handleSubmitAnswer(
    @MessageBody() dto: SubmitAnswerDto,
    @ConnectedSocket() client: Socket,
  ) {
    try {
      const session = await this.sessionService.getSession(dto.quizId);
      if (!session || session.status !== 'running') {
        return client.emit('error', { message: 'No active quiz session' });
      }

      const player = session.players[dto.playerId];
      if (!player || player.answeredCurrentQuestion) {
        return; // Already answered — silently ignore
      }

      // Get current question
      const quiz = await this.quizService.findOne(dto.quizId);
      const question = quiz.questions[session.currentQuestionIndex];

      // Check correctness
      let correct = false;
      if (question.type === QuestionType.SHORT_ANSWER) {
        correct = this.scoreService.checkShortAnswer(
          dto.textAnswer || '',
          question.correctText || '',
        );
      } else {
        correct = dto.optionIndex === question.correctOptionIndex;
      }

      // Calculate score
      const result = this.scoreService.calculate(
        correct,
        dto.timeElapsedMs,
        question.timeLimit * 1000,
        question.basePoints,
        player.streak,
        quiz.scoringMode || ScoringMode.SPEED_ACCURACY,
      );

      const newScore = player.score + result.total;
      const newStreak = correct ? player.streak + 1 : 0;

      // Update player state in Redis
      await this.sessionService.updatePlayer(dto.quizId, dto.playerId, {
        score: newScore,
        streak: newStreak,
        answeredCurrentQuestion: true,
        lastAnswerCorrect: correct,
      });

      // Increment answer count
      const updatedSession = await this.sessionService.getSession(dto.quizId);
      const answerCount = Object.values(updatedSession.players).filter(
        (p) => p.answeredCurrentQuestion,
      ).length;
      await this.sessionService.updateSession(dto.quizId, { answerCount });

      // Send result back to the answering player
      client.emit('answer_result', {
        correct,
        correctOptionIndex: question.correctOptionIndex,
        explanation: question.explanation,
        score: result,
        newTotalScore: newScore,
        streak: newStreak,
      });

      // Broadcast updated answer count to host
      this.server.to(dto.quizId).emit('answer_received', {
        answered: answerCount,
        total: Object.keys(session.players).length,
      });

      // Push updated leaderboard to everyone
      const leaderboard = await this.sessionService.getLeaderboard(dto.quizId);
      this.server.to(dto.quizId).emit('leaderboard_update', leaderboard);

      // Auto-advance if everyone answered
      if (answerCount >= Object.keys(session.players).length) {
        setTimeout(() => this.advanceQuestion(dto.quizId), 2000);
      }
    } catch (err) {
      this.logger.error(err);
      client.emit('error', { message: 'Failed to submit answer' });
    }
  }

  // ─── HOST: START QUIZ ─────────────────────────────────────────

  @SubscribeMessage('host_start_quiz')
  async handleStartQuiz(
    @MessageBody() body: { quizId: string },
    @ConnectedSocket() client: Socket,
  ) {
    try {
      const quiz = await this.quizService.findOne(body.quizId);
      const session = await this.sessionService.getSession(body.quizId);
      if (!session) return client.emit('error', { message: 'Session not found' });

      await this.sessionService.updateSession(body.quizId, {
        status: 'running',
        currentQuestionIndex: 0,
        currentQuestionStartedAt: Date.now(),
      });
      await this.sessionService.resetAnswerTracking(body.quizId);

      const firstQuestion = quiz.questions[0];
      this.server.to(body.quizId).emit('question_started', {
        questionIndex: 0,
        total: quiz.questions.length,
        question: this.sanitizeQuestion(firstQuestion),
        timeLimit: firstQuestion.timeLimit,
      });

      // Start server-side timer to auto-advance
      this.startQuestionTimer(body.quizId, firstQuestion.timeLimit);

      this.logger.log(`Quiz ${body.quizId} started`);
    } catch (err) {
      this.logger.error(err);
    }
  }

  // ─── HOST: NEXT QUESTION ──────────────────────────────────────

  @SubscribeMessage('host_next_question')
  async handleNextQuestion(
    @MessageBody() body: { quizId: string },
    @ConnectedSocket() client: Socket,
  ) {
    await this.advanceQuestion(body.quizId);
  }

  // ─── HOST: PAUSE/RESUME ───────────────────────────────────────

  @SubscribeMessage('host_pause')
  async handlePause(@MessageBody() body: { quizId: string }) {
    const session = await this.sessionService.getSession(body.quizId);
    if (!session) return;
    const newStatus = session.status === 'paused' ? 'running' : 'paused';
    await this.sessionService.updateSession(body.quizId, { status: newStatus });
    this.server.to(body.quizId).emit('quiz_paused', { paused: newStatus === 'paused' });
  }

  // ─── HOST: END QUIZ ───────────────────────────────────────────

  @SubscribeMessage('host_end_quiz')
  async handleEndQuiz(@MessageBody() body: { quizId: string }) {
    await this.endQuiz(body.quizId);
  }

  // ─── PRIVATE HELPERS ──────────────────────────────────────────

  private questionTimers = new Map<string, NodeJS.Timeout>();

  private startQuestionTimer(quizId: string, timeLimitSeconds: number) {
    // Clear any existing timer
    const existing = this.questionTimers.get(quizId);
    if (existing) clearTimeout(existing);

    const timer = setTimeout(() => {
      this.advanceQuestion(quizId);
    }, (timeLimitSeconds + 2) * 1000); // +2s grace period

    this.questionTimers.set(quizId, timer);
  }

  private async advanceQuestion(quizId: string) {
    try {
      const session = await this.sessionService.getSession(quizId);
      if (!session || session.status === 'ended') return;

      const quiz = await this.quizService.findOne(quizId);
      const nextIndex = session.currentQuestionIndex + 1;

      if (nextIndex >= quiz.questions.length) {
        // Quiz finished
        await this.endQuiz(quizId);
        return;
      }

      await this.sessionService.updateSession(quizId, {
        currentQuestionIndex: nextIndex,
        currentQuestionStartedAt: Date.now(),
      });
      await this.sessionService.resetAnswerTracking(quizId);

      const nextQuestion = quiz.questions[nextIndex];

      this.server.to(quizId).emit('question_started', {
        questionIndex: nextIndex,
        total: quiz.questions.length,
        question: this.sanitizeQuestion(nextQuestion),
        timeLimit: nextQuestion.timeLimit,
      });

      this.startQuestionTimer(quizId, nextQuestion.timeLimit);
    } catch (err) {
      this.logger.error('advanceQuestion error:', err);
    }
  }

  private async endQuiz(quizId: string) {
    const session = await this.sessionService.getSession(quizId);
    if (!session) return;

    await this.sessionService.updateSession(quizId, { status: 'ended' });

    const leaderboard = await this.sessionService.getLeaderboard(quizId);
    const finalResults = this.scoreService.buildFinalResults(session.players);

    this.server.to(quizId).emit('quiz_ended', {
      leaderboard,
      finalResults,
      message: 'Quiz complete! Final results:',
    });

    // Persist results to DB via quiz service
    await this.quizService.saveSessionResults(quizId, session.sessionId, session.playerResults);

    // Clear timer
    const timer = this.questionTimers.get(quizId);
    if (timer) { clearTimeout(timer); this.questionTimers.delete(quizId); }

    this.logger.log(`Quiz ${quizId} ended`);
  }

  /**
   * Strip correct answer before sending to participants
   * (Host gets full data; participants get sanitized version)
   */
  private sanitizeQuestion(question: any) {
    return {
      id: question.id,
      type: question.type,
      text: question.text,
      imageUrl: question.imageUrl,
      options: question.options,
      timeLimit: question.timeLimit,
      // correctOptionIndex intentionally omitted
    };
  }
}
