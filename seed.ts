/**
 * QuizPulse Database Seed Script
 * --------------------------------
 * Populates the database with demo quizzes so the app is ready to demo
 * immediately after docker-compose up.
 *
 * Usage:
 *   cd backend
 *   npx ts-node src/seed.ts
 *
 * Or via npm script:
 *   npm run seed
 */

import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { config } from 'dotenv';
import { Quiz, QuizStatus, ScoringMode } from './quiz/entities/quiz.entity';
import { Question, QuestionType } from './quiz/entities/question.entity';
import { QuizSession, SessionStatus } from './quiz/entities/quiz-session.entity';
import { Player } from './quiz/entities/player.entity';

config(); // Load .env

const AppDataSource = new DataSource({
  type:     'postgres',
  host:     process.env.DB_HOST     || 'localhost',
  port:     Number(process.env.DB_PORT) || 5432,
  username: process.env.DB_USER     || 'quizpulse',
  password: process.env.DB_PASS     || 'quizpulse123',
  database: process.env.DB_NAME     || 'quizpulse_db',
  entities: [Quiz, Question, QuizSession, Player],
  synchronize: true,
  logging: false,
});

// ─── Seed Data ──────────────────────────────────────────────────────────────

const DEMO_QUIZZES = [
  {
    title: 'Angular & Web Dev Essentials',
    description: 'Core concepts every Commudle community member should know.',
    roomCode: 'APEX42',
    scoringMode: ScoringMode.SPEED_ACCURACY,
    defaultTimePerQuestion: 20,
    questions: [
      {
        type: QuestionType.MCQ,
        text: 'Which Angular feature allows a component to be embedded in any page with a single HTML tag?',
        options: ['NgModule', 'Custom Element / Web Component', 'Angular Router', 'Service Worker'],
        correctOptionIndex: 1,
        timeLimit: 20,
        basePoints: 300,
        explanation: 'Angular Elements lets you package components as Custom Elements (Web Components), embeddable with a single HTML tag anywhere.',
        orderIndex: 0,
      },
      {
        type: QuestionType.MCQ,
        text: 'What does Redis Pub/Sub enable in a WebSocket-based quiz engine?',
        options: ['Database caching', 'Horizontal socket-server scaling', 'JWT token storage', 'Rate limiting'],
        correctOptionIndex: 1,
        timeLimit: 20,
        basePoints: 300,
        explanation: 'Redis Pub/Sub allows multiple WebSocket server instances to share events, enabling horizontal scaling without sticky sessions.',
        orderIndex: 1,
      },
      {
        type: QuestionType.MCQ,
        text: 'Which protocol does Socket.io fall back to when WebSockets are unavailable?',
        options: ['HTTP Long Polling', 'Server-Sent Events', 'GraphQL Subscriptions', 'WebRTC'],
        correctOptionIndex: 0,
        timeLimit: 15,
        basePoints: 300,
        explanation: 'Socket.io automatically falls back to HTTP Long Polling when the WebSocket handshake fails.',
        orderIndex: 2,
      },
      {
        type: QuestionType.MCQ,
        text: 'In NestJS, which decorator marks a class as a WebSocket gateway?',
        options: ['@Controller()', '@Injectable()', '@WebSocketGateway()', '@Module()'],
        correctOptionIndex: 2,
        timeLimit: 20,
        basePoints: 300,
        explanation: '@WebSocketGateway() tells NestJS to bind this class to a Socket.io namespace and handle WS events.',
        orderIndex: 3,
      },
      {
        type: QuestionType.TRUE_FALSE,
        text: 'NgRx is a state management library for Angular based on the Redux pattern.',
        options: ['True', 'False'],
        correctOptionIndex: 0,
        timeLimit: 10,
        basePoints: 200,
        explanation: 'NgRx implements Redux for Angular using RxJS — actions, reducers, effects, and selectors.',
        orderIndex: 4,
      },
      {
        type: QuestionType.MCQ,
        text: 'What is the correct way to embed QuizPulse in any Commudle page?',
        options: [
          '<iframe src="quiz">',
          '<commudle-quiz [quizId]="id">',
          'require("quiz-engine")',
          'window.loadQuiz()',
        ],
        correctOptionIndex: 1,
        timeLimit: 15,
        basePoints: 300,
        explanation: 'QuizPulse is a Custom Angular Element — a single tag with an @Input() drops the entire engine onto any page.',
        orderIndex: 5,
      },
    ],
  },
  {
    title: 'AI & Machine Learning Basics',
    description: 'Quick fire round on ML fundamentals.',
    roomCode: 'AIML99',
    scoringMode: ScoringMode.SPEED_ACCURACY,
    defaultTimePerQuestion: 25,
    questions: [
      {
        type: QuestionType.MCQ,
        text: 'Which of these is a supervised learning algorithm?',
        options: ['K-Means Clustering', 'Linear Regression', 'DBSCAN', 'PCA'],
        correctOptionIndex: 1,
        timeLimit: 20,
        basePoints: 300,
        explanation: 'Linear Regression is supervised — it learns from labelled (X, y) pairs. The others are unsupervised.',
        orderIndex: 0,
      },
      {
        type: QuestionType.MCQ,
        text: 'What does the "attention mechanism" in transformers primarily help with?',
        options: [
          'Reducing model size',
          'Capturing long-range dependencies in sequences',
          'Speeding up training on GPUs',
          'Preventing gradient vanishing',
        ],
        correctOptionIndex: 1,
        timeLimit: 25,
        basePoints: 300,
        explanation: 'Attention allows the model to weigh the relevance of all positions in the sequence when encoding each token.',
        orderIndex: 1,
      },
      {
        type: QuestionType.TRUE_FALSE,
        text: 'Overfitting occurs when a model performs well on training data but poorly on unseen test data.',
        options: ['True', 'False'],
        correctOptionIndex: 0,
        timeLimit: 10,
        basePoints: 200,
        explanation: 'Overfitting means the model has memorised the training set rather than learning to generalise.',
        orderIndex: 2,
      },
      {
        type: QuestionType.SHORT_ANSWER,
        text: 'What is the name of the optimisation algorithm that adjusts weights using the gradient of the loss function?',
        options: [],
        correctOptionIndex: null,
        correctText: 'gradient descent',
        timeLimit: 30,
        basePoints: 400,
        explanation: 'Gradient Descent (and its variants like SGD, Adam) iteratively nudges weights in the direction that reduces loss.',
        orderIndex: 3,
      },
      {
        type: QuestionType.POLL,
        text: 'Which AI framework do you use most?',
        options: ['TensorFlow', 'PyTorch', 'Scikit-learn', 'JAX'],
        correctOptionIndex: null,
        timeLimit: 15,
        basePoints: 0,
        explanation: '',
        orderIndex: 4,
      },
    ],
  },
];

// ─── Seeder ─────────────────────────────────────────────────────────────────

async function seed() {
  console.log('🌱  Connecting to database...');
  await AppDataSource.initialize();
  console.log('✅  Connected.\n');

  const quizRepo     = AppDataSource.getRepository(Quiz);
  const questionRepo = AppDataSource.getRepository(Question);

  for (const data of DEMO_QUIZZES) {
    // Skip if already seeded
    const existing = await quizRepo.findOne({ where: { roomCode: data.roomCode } });
    if (existing) {
      console.log(`⏭   Quiz "${data.title}" already exists — skipping.`);
      continue;
    }

    // Create quiz
    const quiz = quizRepo.create({
      title:                    data.title,
      description:              data.description,
      roomCode:                 data.roomCode,
      scoringMode:              data.scoringMode,
      defaultTimePerQuestion:   data.defaultTimePerQuestion,
      status:                   QuizStatus.DRAFT,
      hostUserId:               'seed-host-id',
      shuffleQuestions:         false,
      shuffleOptions:           false,
    });
    const savedQuiz = await quizRepo.save(quiz);

    // Create questions
    for (const qData of data.questions) {
      const question = questionRepo.create({
        quizId:             savedQuiz.id,
        type:               qData.type as QuestionType,
        text:               qData.text,
        options:            qData.options,
        correctOptionIndex: qData.correctOptionIndex ?? undefined,
        correctText:        (qData as any).correctText,
        timeLimit:          qData.timeLimit,
        basePoints:         qData.basePoints,
        explanation:        qData.explanation,
        orderIndex:         qData.orderIndex,
      });
      await questionRepo.save(question);
    }

    console.log(`✅  Seeded: "${data.title}"  [Room: ${data.roomCode}]  (${data.questions.length} questions)`);
  }

  console.log('\n🎉  Seed complete!\n');
  console.log('Room codes you can use to demo:');
  DEMO_QUIZZES.forEach((q) => {
    console.log(`  • ${q.roomCode}  →  ${q.title}`);
  });

  await AppDataSource.destroy();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
