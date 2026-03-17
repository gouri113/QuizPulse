import { Injectable } from '@nestjs/common';
import { ScoringMode } from '../quiz/entities/quiz.entity';

export interface ScoreResult {
  correct: boolean;
  basePoints: number;
  speedBonus: number;
  streakBonus: number;
  total: number;
}

@Injectable()
export class ScoreService {
  /**
   * Calculate score for a submitted answer.
   *
   * @param correct         Whether the answer was correct
   * @param timeElapsedMs   How many ms since the question started
   * @param timeLimitMs     Total time allowed for the question (ms)
   * @param basePoints      Base points configured for this question
   * @param currentStreak   Player's current correct-answer streak (before this answer)
   * @param scoringMode     Quiz-level scoring mode
   */
  calculate(
    correct: boolean,
    timeElapsedMs: number,
    timeLimitMs: number,
    basePoints: number,
    currentStreak: number,
    scoringMode: ScoringMode,
  ): ScoreResult {
    if (!correct) {
      return { correct: false, basePoints: 0, speedBonus: 0, streakBonus: 0, total: 0 };
    }

    let speed = 0;
    let streak = 0;

    if (scoringMode === ScoringMode.SPEED_ACCURACY) {
      // Speed bonus: up to 200 extra pts, linearly decaying over time limit
      const timeRatio = Math.max(0, 1 - timeElapsedMs / timeLimitMs);
      speed = Math.floor(timeRatio * 200);
    }

    if (scoringMode !== ScoringMode.ACCURACY_ONLY) {
      // Streak bonus: 50 pts per consecutive correct answer (after 2nd in a row)
      if (currentStreak >= 2) {
        streak = Math.min(currentStreak, 10) * 50;
      }
    }

    return {
      correct: true,
      basePoints,
      speedBonus: speed,
      streakBonus: streak,
      total: basePoints + speed + streak,
    };
  }

  /**
   * Check if a short-answer response is correct (case-insensitive, trimmed)
   */
  checkShortAnswer(submitted: string, correct: string): boolean {
    return submitted.trim().toLowerCase() === correct.trim().toLowerCase();
  }

  /**
   * Build final results summary for quiz end event
   */
  buildFinalResults(
    players: Record<string, { name: string; score: number; streak: number }>,
  ): Array<{ rank: number; name: string; score: number }> {
    return Object.values(players)
      .sort((a, b) => b.score - a.score)
      .map((p, i) => ({ rank: i + 1, name: p.name, score: p.score }));
  }
}
