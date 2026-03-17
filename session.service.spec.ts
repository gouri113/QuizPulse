/**
 * SessionService Unit Tests
 * Tests Redis session management in isolation using a mock Redis client
 */

import { SessionService, LiveSession, LivePlayer } from '../src/session/session.service';
import { ConfigService } from '@nestjs/config';

// ── Mock ioredis ─────────────────────────────────────────────────────────────

const store: Record<string, string> = {};

const mockRedis = {
  setex: jest.fn(async (key, _ttl, val) => { store[key] = val; return 'OK'; }),
  get:   jest.fn(async (key) => store[key] ?? null),
  del:   jest.fn(async (key) => { delete store[key]; return 1; }),
  publish:   jest.fn(),
  subscribe: jest.fn(),
  on: jest.fn(),
  quit: jest.fn(),
  connect: jest.fn(),
};

jest.mock('ioredis', () => {
  return jest.fn().mockImplementation(() => mockRedis);
});

// ── Helpers ──────────────────────────────────────────────────────────────────

function makeSession(overrides: Partial<LiveSession> = {}): LiveSession {
  return {
    quizId: 'quiz-001',
    sessionId: 'session-001',
    roomCode: 'TEST01',
    status: 'waiting',
    currentQuestionIndex: 0,
    currentQuestionStartedAt: Date.now(),
    players: {},
    answerCount: 0,
    ...overrides,
  };
}

function makePlayer(overrides: Partial<LivePlayer> = {}): LivePlayer {
  return {
    id: 'player-001',
    name: 'Alice',
    socketId: 'socket-001',
    score: 0,
    streak: 0,
    answeredCurrentQuestion: false,
    lastAnswerCorrect: false,
    ...overrides,
  };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('SessionService', () => {
  let service: SessionService;

  beforeEach(() => {
    jest.clearAllMocks();
    Object.keys(store).forEach((k) => delete store[k]);

    const configService = {
      get: (key: string, def?: any) => def,
    } as unknown as ConfigService;

    service = new SessionService(configService);
    (service as any).client = mockRedis;
    (service as any).publisher = mockRedis;
    (service as any).subscriber = mockRedis;
  });

  // ── createSession / getSession ─────────────────────────────────

  describe('createSession() / getSession()', () => {
    it('stores and retrieves a session', async () => {
      const session = makeSession();
      await service.createSession(session);
      const retrieved = await service.getSession('quiz-001');
      expect(retrieved).toMatchObject({ quizId: 'quiz-001', roomCode: 'TEST01' });
    });

    it('returns null for unknown quizId', async () => {
      const result = await service.getSession('nonexistent');
      expect(result).toBeNull();
    });

    it('indexes session by room code', async () => {
      const session = makeSession();
      await service.createSession(session);
      const retrieved = await service.getSessionByRoomCode('TEST01');
      expect(retrieved?.quizId).toBe('quiz-001');
    });
  });

  // ── updateSession ─────────────────────────────────────────────

  describe('updateSession()', () => {
    it('merges partial updates into existing session', async () => {
      await service.createSession(makeSession());
      await service.updateSession('quiz-001', { status: 'running', currentQuestionIndex: 2 });
      const updated = await service.getSession('quiz-001');
      expect(updated?.status).toBe('running');
      expect(updated?.currentQuestionIndex).toBe(2);
      expect(updated?.roomCode).toBe('TEST01');  // unchanged field preserved
    });

    it('throws if session does not exist', async () => {
      await expect(
        service.updateSession('ghost-quiz', { status: 'running' }),
      ).rejects.toThrow('Session not found');
    });
  });

  // ── addPlayer / removePlayer ───────────────────────────────────

  describe('addPlayer() / removePlayer()', () => {
    it('adds a player to the session', async () => {
      await service.createSession(makeSession());
      await service.addPlayer('quiz-001', makePlayer());
      const session = await service.getSession('quiz-001');
      expect(session?.players['player-001']).toBeDefined();
      expect(session?.players['player-001'].name).toBe('Alice');
    });

    it('removes a player from the session', async () => {
      const session = makeSession({ players: { 'player-001': makePlayer() } });
      await service.createSession(session);
      await service.removePlayer('quiz-001', 'player-001');
      const updated = await service.getSession('quiz-001');
      expect(updated?.players['player-001']).toBeUndefined();
    });
  });

  // ── updatePlayer ──────────────────────────────────────────────

  describe('updatePlayer()', () => {
    it('updates specific player fields', async () => {
      const session = makeSession({ players: { 'player-001': makePlayer() } });
      await service.createSession(session);
      await service.updatePlayer('quiz-001', 'player-001', { score: 450, streak: 1 });
      const updated = await service.getSession('quiz-001');
      expect(updated?.players['player-001'].score).toBe(450);
      expect(updated?.players['player-001'].streak).toBe(1);
      expect(updated?.players['player-001'].name).toBe('Alice');  // preserved
    });
  });

  // ── getLeaderboard ────────────────────────────────────────────

  describe('getLeaderboard()', () => {
    it('returns players sorted by score descending', async () => {
      const session = makeSession({
        players: {
          'p1': makePlayer({ id: 'p1', name: 'Alice', score: 900,  streak: 2 }),
          'p2': makePlayer({ id: 'p2', name: 'Bob',   score: 1200, streak: 0 }),
          'p3': makePlayer({ id: 'p3', name: 'Carol', score: 600,  streak: 1 }),
        },
      });
      await service.createSession(session);
      const lb = await service.getLeaderboard('quiz-001');
      expect(lb[0].name).toBe('Bob');
      expect(lb[1].name).toBe('Alice');
      expect(lb[2].name).toBe('Carol');
    });

    it('returns empty array for unknown quizId', async () => {
      const lb = await service.getLeaderboard('no-session');
      expect(lb).toEqual([]);
    });
  });

  // ── resetAnswerTracking ───────────────────────────────────────

  describe('resetAnswerTracking()', () => {
    it('resets answeredCurrentQuestion for all players and answerCount to 0', async () => {
      const session = makeSession({
        players: {
          'p1': makePlayer({ id: 'p1', answeredCurrentQuestion: true }),
          'p2': makePlayer({ id: 'p2', answeredCurrentQuestion: true }),
        },
        answerCount: 2,
      });
      await service.createSession(session);
      await service.resetAnswerTracking('quiz-001');
      const updated = await service.getSession('quiz-001');
      expect(updated?.players['p1'].answeredCurrentQuestion).toBe(false);
      expect(updated?.players['p2'].answeredCurrentQuestion).toBe(false);
      expect(updated?.answerCount).toBe(0);
    });
  });
});
