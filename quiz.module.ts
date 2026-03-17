import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QuizController } from './quiz.controller';
import { QuizService } from './quiz.service';
import { QuizGateway } from './quiz.gateway';
import { Quiz } from './entities/quiz.entity';
import { Question } from './entities/question.entity';
import { Player } from './entities/player.entity';
import { QuizSession } from './entities/quiz-session.entity';
import { SessionModule } from '../session/session.module';
import { ScoreModule } from '../score/score.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Quiz, Question, Player, QuizSession]),
    SessionModule,
    ScoreModule,
  ],
  controllers: [QuizController],
  providers: [QuizService, QuizGateway],
  exports: [QuizService],
})
export class QuizModule {}
