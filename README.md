# ⚡ QuizPulse
### Reusable · Real-Time · Production-Ready Quiz Engine for Commudle
> VIT Code Apex 2.0 — Track 1: Web Development (Problem Statement 1.2)

---

## Overview

QuizPulse is a modular, plug-and-play quiz engine that embeds into any page in Commudle
with a single Angular component tag. It supports real-time participant joining, live
leaderboards, multiple question types, and scales horizontally using Redis Pub/Sub.

```html
<!-- Embed anywhere in Commudle -->
<commudle-quiz [quizId]="quizId" [hostMode]="false"></commudle-quiz>
```

---

## Architecture

```
┌─────────────────────────────────────────────┐
│              Angular Frontend                │
│  <commudle-quiz>  Host  Participant  Board   │
└───────────────────┬─────────────────────────┘
                    │ WebSocket (Socket.io)
┌───────────────────▼─────────────────────────┐
│           NestJS WebSocket Gateway           │
│   QuizService  ScoreService  SessionService  │
└──────┬──────────────────────────┬────────────┘
       │ TypeORM                  │ ioredis
┌──────▼──────┐          ┌────────▼────────────┐
│ PostgreSQL  │          │   Redis Pub/Sub      │
│ (templates) │          │ (live session state) │
└─────────────┘          └─────────────────────┘
```

---

## Tech Stack

| Layer       | Technology                        |
|-------------|-----------------------------------|
| Frontend    | Angular 17, NgRx, Nebular UI      |
| Backend     | NestJS, Socket.io, TypeScript     |
| Real-time   | Redis Pub/Sub (ioredis)           |
| Database    | PostgreSQL + TypeORM              |
| Queue       | BullMQ                            |
| Auth        | Passport.js + JWT                 |
| Testing     | Jest + Cypress                    |
| DevOps      | Docker + Kubernetes               |

---

## Quick Start

### Prerequisites
- Node.js 18+
- Docker & Docker Compose

### Run with Docker (Recommended)
```bash
git clone <repo>
cd quizpulse
docker-compose up --build
```

- Backend API:   http://localhost:3000
- Frontend:      http://localhost:4200
- Redis:         localhost:6379
- PostgreSQL:    localhost:5432

### Run Locally (Dev)
```bash
# Backend
cd backend
npm install
cp .env.example .env
npm run start:dev

# Frontend (new terminal)
cd frontend
npm install
ng serve
```

---

## Project Structure

```
quizpulse/
├── backend/
│   ├── src/
│   │   ├── main.ts
│   │   ├── app.module.ts
│   │   ├── quiz/
│   │   │   ├── quiz.module.ts
│   │   │   ├── quiz.controller.ts
│   │   │   ├── quiz.service.ts
│   │   │   ├── quiz.gateway.ts        ← WebSocket gateway
│   │   │   ├── dto/
│   │   │   │   ├── create-quiz.dto.ts
│   │   │   │   └── submit-answer.dto.ts
│   │   │   └── entities/
│   │   │       ├── quiz.entity.ts
│   │   │       └── question.entity.ts
│   │   ├── session/
│   │   │   └── session.service.ts     ← Redis session manager
│   │   ├── score/
│   │   │   └── score.service.ts       ← Scoring logic
│   │   └── auth/
│   │       └── auth.guard.ts
│   ├── package.json
│   ├── tsconfig.json
│   └── Dockerfile
├── frontend/
│   ├── src/app/quiz-engine/
│   │   ├── quiz-engine.module.ts
│   │   ├── quiz-engine.component.ts   ← Root embeddable component
│   │   ├── components/
│   │   │   ├── host/
│   │   │   ├── participant/
│   │   │   ├── leaderboard/
│   │   │   └── creator/
│   │   ├── services/
│   │   │   ├── socket.service.ts      ← WebSocket client
│   │   │   └── quiz-api.service.ts
│   │   └── store/
│   │       └── quiz.store.ts          ← NgRx state
│   ├── package.json
│   └── Dockerfile
├── docker-compose.yml
└── README.md
```

---

## WebSocket Events Reference

| Event (Client → Server)  | Payload                        | Description              |
|--------------------------|--------------------------------|--------------------------|
| `join_quiz`              | `{ quizId, playerName }`       | Player joins a quiz room |
| `submit_answer`          | `{ questionId, optionIndex }`  | Player submits an answer |
| `host_next_question`     | `{ quizId }`                   | Host advances question   |
| `host_pause`             | `{ quizId }`                   | Host pauses the quiz     |
| `host_end_quiz`          | `{ quizId }`                   | Host ends the quiz       |

| Event (Server → Client)  | Payload                        | Description              |
|--------------------------|--------------------------------|--------------------------|
| `quiz_state`             | Full quiz state object         | On join, sync state      |
| `question_started`       | `{ question, timeLimit }`      | New question broadcast   |
| `answer_received`        | `{ count, total }`             | Answer count update      |
| `leaderboard_update`     | Array of `{ name, score }`     | Live leaderboard push    |
| `quiz_ended`             | Final results                  | Quiz finished            |

---

## Scoring Algorithm

```
baseScore    = 300 (for correct answer)
speedBonus   = floor((timeRemaining / timeLimit) * 200)
streakBonus  = streak >= 3 ? streak * 50 : 0
totalScore  += baseScore + speedBonus + streakBonus
```

---

## License
MIT — Built for VIT Code Apex 2.0
