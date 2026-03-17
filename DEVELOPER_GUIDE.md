# QuizPulse — Developer Guide

## Quickest Possible Start (Docker)

```bash
# 1. Clone and enter
git clone https://github.com/your-team/quizpulse.git
cd quizpulse

# 2. Copy env
cp backend/.env.example backend/.env

# 3. Start everything
docker compose up --build

# 4. Seed demo data
docker exec quizpulse_backend npm run seed

# 5. Open browser
open http://localhost:4200
```

**That's it.** The seed script creates two demo quizzes:

| Room Code | Quiz Title                     |
|-----------|-------------------------------|
| `APEX42`  | Angular & Web Dev Essentials  |
| `AIML99`  | AI & Machine Learning Basics  |

---

## Local Development (No Docker)

### Prerequisites
- Node.js 18+
- PostgreSQL 15+ running locally
- Redis 7+ running locally

### Backend

```bash
cd backend
npm install
cp .env.example .env        # Edit with your local DB/Redis credentials
npm run start:dev           # Hot-reload dev server on :3000
npm run seed                # Seed demo quizzes
npm run test                # Unit tests
npm run test:cov            # With coverage report
```

### Frontend

```bash
cd frontend
npm install
ng serve                    # Dev server on :4200 with API proxy
```

The `proxy.conf.json` automatically forwards:
- `/api/*` → `http://localhost:3000`  
- `/quiz/*` → `ws://localhost:3000` (WebSocket)

---

## How to Run a Live Demo

1. Open **http://localhost:4200** in two separate browser windows
2. **Window 1** — Add `?hostMode=true&quizId=<id>` to the URL to get the host view
3. **Window 2** — Leave as-is to get the participant join screen
4. In Window 2, enter room code `APEX42` and your name
5. In Window 1, click **Start Quiz**
6. Both windows update live in real-time

---

## Project Structure Quick Reference

```
quizpulse/
│
├── backend/src/
│   ├── main.ts                          Entry point
│   ├── app.module.ts                    Root module
│   ├── health/                          /api/v1/health endpoint
│   ├── quiz/
│   │   ├── quiz.gateway.ts              ⭐ WebSocket gateway (all real-time logic)
│   │   ├── quiz.service.ts              Quiz CRUD + session lifecycle
│   │   ├── quiz.controller.ts           REST endpoints
│   │   ├── entities/                    TypeORM entities
│   │   └── dto/                         Validated request shapes
│   ├── session/
│   │   └── session.service.ts           ⭐ Redis session store
│   ├── score/
│   │   └── score.service.ts             ⭐ Scoring algorithm
│   ├── auth/
│   │   └── auth.guard.ts                JWT guards (HTTP + WS)
│   └── seed.ts                          Demo data seeder
│
├── frontend/src/app/quiz-engine/
│   ├── quiz-engine.component.ts         ⭐ <commudle-quiz> entry point
│   ├── quiz-engine.module.ts            Angular module (import this to embed)
│   ├── services/
│   │   ├── socket.service.ts            ⭐ Socket.io client wrapper
│   │   └── quiz-api.service.ts          REST API calls
│   ├── store/
│   │   ├── quiz.store.ts                NgRx state, actions, selectors
│   │   └── quiz.effects.ts             Socket → Store wiring + timer
│   └── components/
│       ├── participant/                 Player join, answer, result views
│       ├── host/                        Host dashboard with live stats
│       ├── leaderboard/                 Animated podium + ranked list
│       ├── creator/                     Drag-drop quiz builder
│       └── shared/                      Timer ring, answer bar
│
├── k8s/deployment.yaml                  Kubernetes manifests + HPA
├── .github/workflows/ci.yml            GitHub Actions CI/CD
├── docker-compose.yml                   Local full-stack setup
└── QuizPulse.postman_collection.json    API test collection
```

---

## Adding a New Question Type

1. Add enum value to `QuestionType` in `question.entity.ts`
2. Add validation in `create-quiz.dto.ts`
3. Handle correct-check logic in `quiz.gateway.ts → handleSubmitAnswer()`
4. Add UI in `participant.component.ts` (new `*ngIf` block for the type)
5. Add type button in `creator.component.ts → questionTypes` array

---

## WebSocket Event Flow (Sequence)

```
Host                     Server                    Players
 |                          |                         |
 |-- host_start_quiz ------>|                         |
 |                          |-- question_started ---->|  (all players)
 |                          |                         |
 |                          |<-- submit_answer -------|  (each player)
 |                          |-- answer_result ------->|  (answering player)
 |                          |-- leaderboard_update -->|  (all players)
 |                          |-- answer_received ------>|  (host)
 |                          |                         |
 |-- host_next_question --->|                         |
 |                          |-- question_started ---->|  (all players)
 |                          |        ...              |
 |-- host_end_quiz -------->|                         |
 |                          |-- quiz_ended ---------->|  (all players)
```

---

## Environment Variables

| Variable           | Default       | Description                        |
|--------------------|---------------|------------------------------------|
| `PORT`             | `3000`        | Backend HTTP/WS port               |
| `DB_HOST`          | `localhost`   | PostgreSQL host                    |
| `DB_PORT`          | `5432`        | PostgreSQL port                    |
| `DB_USER`          | `quizpulse`   | PostgreSQL user                    |
| `DB_PASS`          | —             | PostgreSQL password (required)     |
| `DB_NAME`          | `quizpulse_db`| PostgreSQL database name           |
| `REDIS_HOST`       | `localhost`   | Redis host                         |
| `REDIS_PORT`       | `6379`        | Redis port                         |
| `JWT_SECRET`       | —             | JWT signing secret (required)      |
| `CORS_ORIGIN`      | `http://localhost:4200` | Allowed CORS origin    |
| `NODE_ENV`         | `development` | `development` or `production`      |

---

## Scoring Formula

```
Given:
  correct         = true / false
  timeElapsed     = ms since question started
  timeLimit       = ms allowed for question
  basePoints      = configured per question (default 300)
  streak          = consecutive correct answers before this one
  scoringMode     = speed_accuracy | accuracy_only | first_correct

If correct:
  speedBonus  = floor((1 - timeElapsed/timeLimit) × 200)   -- only if speed_accuracy
  streakBonus = min(streak, 10) × 50                        -- only if streak >= 2
  total       = basePoints + speedBonus + streakBonus

If wrong:
  total = 0, streak resets to 0
```

---

## Running Tests

```bash
# Backend unit tests
cd backend
npm test                    # All unit tests
npm run test:cov            # With HTML coverage report

# Frontend E2E (requires running stack)
cd frontend
npx cypress open            # Interactive mode
npx cypress run             # Headless CI mode
```

---

## Deployment Checklist

- [ ] Set strong `JWT_SECRET` in production secrets
- [ ] Change default DB password
- [ ] Set `CORS_ORIGIN` to production frontend URL
- [ ] Apply Kubernetes manifests: `kubectl apply -f k8s/`
- [ ] Run database seed: `kubectl exec deploy/quizpulse-backend -- npm run seed`
- [ ] Verify health endpoint: `curl https://your-domain/api/v1/health`
