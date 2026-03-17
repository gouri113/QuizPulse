/**
 * Quiz Gateway Unit Tests
 * Tests the WebSocket event handlers in isolation
 */

import { Test, TestingModule } from '@nestjs/testing';
import { QuizGateway } from '../src/quiz/quiz.gateway';
import { SessionService } from '../src/session/session.service';
import { ScoreService } from '../src/score/score.service';
import { QuizService } from '../src/quiz/quiz.service';
import { ScoringMode } from '../src/quiz/entities/quiz.entity';
import { QuestionType } from '../src/quiz/entities/question.entity';

// ── Mocks ────────────────────────────────────────────────────────────────────

const mockSessionService = {
  getSession: jest.fn(),
  getSessionByRoomCode: jest.fn(),
  createSession: jest.fn(),
  updateSession: jest.fn(),
  addPlayer: jest.fn(),
  removePlayer: jest.fn(),
  updatePlayer: jest.fn(),
  getLeaderboard: jest.fn(),
  resetAnswerTracking: jest.fn(),
};

const mockScoreService = {
  calculate: jest.fn(),
  checkShortAnswer: jest.fn(),
  buildFinalResults: jest.fn(),
};

const mockQuizService = {
  findOne: jest.fn(),
  saveSessionResults: jest.fn(),
};

const mockServer = {
  to: jest.fn().mockReturnThis(),
  emit: jest.fn(),
};

const mockSocket = {
  id: 'socket-test-001',
  join: jest.fn(),
  emit: jest.fn(),
  to: jest.fn().mockReturnThis(),
};

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('QuizGateway', () => {
  let gateway: QuizGateway;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QuizGateway,
        { provide: SessionService, useValue: mockSessionService },
        { provide: ScoreService,   useValue: mockScoreService },
        { provide: QuizService,    useValue: mockQuizService },
      ],
    }).compile();

    gateway        = module.get<QuizGateway>(QuizGateway);
    gateway.server = mockServer as any;

    jest.clearAllMocks();
  });

  // ── handleJoinQuiz ─────────────────────────────────────────────

  describe('handleJoinQuiz()', () => {
    const validSession = {
      quizId: 'quiz-001',
      sessionId: 'session-001',
      roomCode: 'TEST01',
      status: 'waiting',
      currentQuestionIndex: 0,
      players: {},
      answerCount: 0,
    };

    it('emits error when room code is not found', async () => {
      mockSessionService.getSessionByRoomCode.mockResolvedValue(null);

      await gateway.handleJoinQuiz(
        { roomCode: 'XXXXXX', playerName: 'Alice' },
        mockSocket as any,
      );

      expect(mockSocket.emit).toHaveBeenCalledWith('error', {
        message: 'Room not found',
      });
    });

    it('emits error when quiz has already ended', async () => {
      mockSessionService.getSessionByRoomCode.mockResolvedValue({
        ...validSession,
        status: 'ended',
      });

      await gateway.handleJoinQuiz(
        { roomCode: 'TEST01', playerName: 'Alice' },
        mockSocket as any,
      );

      expect(mockSocket.emit).toHaveBeenCalledWith('error', {
        message: 'Quiz has ended',
      });
    });

    it('joins the socket room and emits quiz_joined on success', async () => {
      mockSessionService.getSessionByRoomCode.mockResolvedValue(validSession);
      mockSessionService.addPlayer.mockResolvedValue(undefined);
      mockQuizService.findOne.mockResolvedValue({
        id: 'quiz-001',
        title: 'Test Quiz',
        questions: [{ id: 'q1' }, { id: 'q2' }],
      });

      await gateway.handleJoinQuiz(
        { roomCode: 'TEST01', playerName: 'Alice' },
        mockSocket as any,
      );

      expect(mockSocket.join).toHaveBeenCalledWith('quiz-001');
      expect(mockSocket.emit).toHaveBeenCalledWith(
        'quiz_joined',
        expect.objectContaining({
          quizId: 'quiz-001',
          sessionStatus: 'waiting',
        }),
      );
    });
  });

  // ── handleSubmitAnswer ─────────────────────────────────────────

  describe('handleSubmitAnswer()', () => {
    const liveSession = {
      quizId: 'quiz-001',
      status: 'running',
      currentQuestionIndex: 0,
      players: {
        'player-001': {
          id: 'player-001',
          name: 'Alice',
          score: 0,
          streak: 0,
          answeredCurrentQuestion: false,
        },
      },
      answerCount: 0,
    };

    const quiz = {
      id: 'quiz-001',
      scoringMode: ScoringMode.SPEED_ACCURACY,
      questions: [
        {
          id: 'q-001',
          type: QuestionType.MCQ,
          text: 'Test question',
          options: ['A', 'B', 'C', 'D'],
          correctOptionIndex: 1,
          timeLimit: 20,
          basePoints: 300,
          explanation: 'B is correct',
        },
      ],
    };

    it('ignores submission if player already answered', async () => {
      const sessionWithAnswered = {
        ...liveSession,
        players: {
          'player-001': { ...liveSession.players['player-001'], answeredCurrentQuestion: true },
        },
      };
      mockSessionService.getSession.mockResolvedValue(sessionWithAnswered);

      await gateway.handleSubmitAnswer(
        { quizId: 'quiz-001', questionId: 'q-001', playerId: 'player-001', optionIndex: 1, timeElapsedMs: 5000 },
        mockSocket as any,
      );

      expect(mockSocket.emit).not.toHaveBeenCalled();
    });

    it('calculates score and emits answer_result for correct answer', async () => {
      mockSessionService.getSession.mockResolvedValue(liveSession);
      mockQuizService.findOne.mockResolvedValue(quiz);
      mockScoreService.calculate.mockReturnValue({
        correct: true,
        basePoints: 300,
        speedBonus: 150,
        streakBonus: 0,
        total: 450,
      });
      mockSessionService.updatePlayer.mockResolvedValue(undefined);
      mockSessionService.getSession.mockResolvedValueOnce(liveSession)
        .mockResolvedValueOnce({ ...liveSession, answerCount: 1 });
      mockSessionService.updateSession.mockResolvedValue(undefined);
      mockSessionService.getLeaderboard.mockResolvedValue([
        { name: 'Alice', score: 450, streak: 1 },
      ]);

      await gateway.handleSubmitAnswer(
        { quizId: 'quiz-001', questionId: 'q-001', playerId: 'player-001', optionIndex: 1, timeElapsedMs: 5000 },
        mockSocket as any,
      );

      expect(mockSocket.emit).toHaveBeenCalledWith(
        'answer_result',
        expect.objectContaining({
          correct: true,
          correctOptionIndex: 1,
        }),
      );
    });

    it('emits answer_result with correct=false for wrong answer', async () => {
      mockSessionService.getSession.mockResolvedValue(liveSession);
      mockQuizService.findOne.mockResolvedValue(quiz);
      mockScoreService.calculate.mockReturnValue({
        correct: false,
        basePoints: 0,
        speedBonus: 0,
        streakBonus: 0,
        total: 0,
      });
      mockSessionService.updatePlayer.mockResolvedValue(undefined);
      mockSessionService.getSession.mockResolvedValueOnce(liveSession)
        .mockResolvedValueOnce({ ...liveSession, answerCount: 1 });
      mockSessionService.updateSession.mockResolvedValue(undefined);
      mockSessionService.getLeaderboard.mockResolvedValue([]);

      await gateway.handleSubmitAnswer(
        { quizId: 'quiz-001', questionId: 'q-001', playerId: 'player-001', optionIndex: 0, timeElapsedMs: 8000 },
        mockSocket as any,
      );

      expect(mockSocket.emit).toHaveBeenCalledWith(
        'answer_result',
        expect.objectContaining({ correct: false }),
      );
    });
  });

  // ── handleDisconnect ───────────────────────────────────────────

  describe('handleDisconnect()', () => {
    it('removes player from session on disconnect', async () => {
      // Simulate a connected socket in the map
      (gateway as any).socketMap.set('socket-test-001', {
        quizId: 'quiz-001',
        playerId: 'player-001',
      });

      await gateway.handleDisconnect(mockSocket as any);

      expect(mockSessionService.removePlayer).toHaveBeenCalledWith(
        'quiz-001',
        'player-001',
      );
    });

    it('does nothing if socket was not in a quiz room', async () => {
      // Different socket ID — not in map
      const strangerSocket = { id: 'unknown-socket', emit: jest.fn() };
      await gateway.handleDisconnect(strangerSocket as any);
      expect(mockSessionService.removePlayer).not.toHaveBeenCalled();
    });
  });
});
