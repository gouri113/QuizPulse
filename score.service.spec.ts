import { ScoreService } from '../src/score/score.service';
import { ScoringMode } from '../src/quiz/entities/quiz.entity';

describe('ScoreService', () => {
  let service: ScoreService;

  beforeEach(() => {
    service = new ScoreService();
  });

  // ── calculate() ─────────────────────────────────────────────────

  describe('calculate()', () => {
    it('returns zero score for wrong answer regardless of mode', () => {
      const result = service.calculate(
        false, 5000, 20000, 300, 0, ScoringMode.SPEED_ACCURACY,
      );
      expect(result.total).toBe(0);
      expect(result.correct).toBe(false);
    });

    it('gives base points for correct answer with accuracy-only mode', () => {
      const result = service.calculate(
        true, 10000, 20000, 300, 0, ScoringMode.ACCURACY_ONLY,
      );
      expect(result.basePoints).toBe(300);
      expect(result.speedBonus).toBe(0);
      expect(result.total).toBe(300);
    });

    it('gives speed bonus when answered fast', () => {
      // Answered at 1s of a 20s question = 95% time remaining
      const result = service.calculate(
        true, 1000, 20000, 300, 0, ScoringMode.SPEED_ACCURACY,
      );
      expect(result.speedBonus).toBeGreaterThan(150);
      expect(result.total).toBeGreaterThan(450);
    });

    it('gives less speed bonus when answered late', () => {
      // Answered at 18s of a 20s question = 10% time remaining
      const result = service.calculate(
        true, 18000, 20000, 300, 0, ScoringMode.SPEED_ACCURACY,
      );
      expect(result.speedBonus).toBeLessThan(30);
    });

    it('gives streak bonus after 2 consecutive correct answers', () => {
      // streak = 2 means this is the 3rd correct in a row
      const result = service.calculate(
        true, 5000, 20000, 300, 2, ScoringMode.SPEED_ACCURACY,
      );
      expect(result.streakBonus).toBeGreaterThan(0);
      expect(result.streakBonus).toBe(2 * 50); // streak * 50
    });

    it('caps streak bonus at 10x', () => {
      const result = service.calculate(
        true, 5000, 20000, 300, 15, ScoringMode.SPEED_ACCURACY,
      );
      expect(result.streakBonus).toBe(10 * 50); // capped at 10
    });

    it('gives no streak bonus in accuracy-only mode', () => {
      const result = service.calculate(
        true, 5000, 20000, 300, 5, ScoringMode.ACCURACY_ONLY,
      );
      expect(result.streakBonus).toBe(0);
    });
  });

  // ── checkShortAnswer() ──────────────────────────────────────────

  describe('checkShortAnswer()', () => {
    it('matches case-insensitively', () => {
      expect(service.checkShortAnswer('NestJS', 'nestjs')).toBe(true);
      expect(service.checkShortAnswer('ANGULAR', 'Angular')).toBe(true);
    });

    it('trims whitespace before comparing', () => {
      expect(service.checkShortAnswer('  redis  ', 'redis')).toBe(true);
    });

    it('returns false for wrong answer', () => {
      expect(service.checkShortAnswer('Vue', 'React')).toBe(false);
    });
  });

  // ── buildFinalResults() ─────────────────────────────────────────

  describe('buildFinalResults()', () => {
    it('sorts players by score descending and assigns ranks', () => {
      const players = {
        p1: { name: 'Alice', score: 900,  streak: 3 },
        p2: { name: 'Bob',   score: 1200, streak: 1 },
        p3: { name: 'Carol', score: 600,  streak: 0 },
      };
      const results = service.buildFinalResults(players);
      expect(results[0]).toEqual({ rank: 1, name: 'Bob',   score: 1200 });
      expect(results[1]).toEqual({ rank: 2, name: 'Alice', score: 900  });
      expect(results[2]).toEqual({ rank: 3, name: 'Carol', score: 600  });
    });

    it('handles empty players', () => {
      expect(service.buildFinalResults({})).toEqual([]);
    });
  });
});
