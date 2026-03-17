// cypress/e2e/quiz-flow.cy.ts
// End-to-end test: participant joins a quiz and submits an answer

describe('QuizPulse — Participant Flow', () => {
  beforeEach(() => {
    cy.visit('/');
  });

  it('renders the embed component on the page', () => {
    cy.get('commudle-quiz').should('exist');
  });

  it('shows the join screen when not yet joined', () => {
    cy.get('input[placeholder*="Room Code"]', { timeout: 5000 }).should('be.visible');
    cy.get('input[placeholder*="Your name"]').should('be.visible');
  });

  it('shows error when entering a non-existent room code', () => {
    cy.get('input[placeholder*="Room Code"]').type('XXXXX');
    cy.get('input[placeholder*="Your name"]').type('Test Player');
    cy.get('button').contains('Join Quiz').click();
    cy.contains('Room not found', { timeout: 4000 }).should('be.visible');
  });

  it('joins successfully with a valid room code', () => {
    // Pre-condition: backend must have DEMO42 session open
    // (Use cy.request to set it up, or use a fixture)
    cy.intercept('POST', '**/join_quiz').as('joinEvent');

    cy.get('input[placeholder*="Room Code"]').type('DEMO42');
    cy.get('input[placeholder*="Your name"]').type('Cypress Bot');
    cy.get('button').contains('Join Quiz').click();

    // Should show the waiting room
    cy.contains('Waiting for the host', { timeout: 6000 }).should('be.visible');
  });

  it('displays question options after host starts the quiz', () => {
    // Simulate receiving a question_started event
    cy.window().then((win: any) => {
      win.__quizSocket?.emit('question_started', {
        questionIndex: 0,
        total: 5,
        question: {
          id: 'q-001',
          type: 'mcq',
          text: 'What is 2 + 2?',
          options: ['3', '4', '5', '6'],
        },
        timeLimit: 20,
      });
    });

    cy.contains('What is 2 + 2?', { timeout: 3000 }).should('be.visible');
    cy.get('.option-btn').should('have.length', 4);
  });

  it('shows correct/wrong feedback after answering', () => {
    cy.get('.option-btn').first().click();
    cy.get('.result-feedback').should('be.visible');
  });
});

// ── Host flow ────────────────────────────────────────────────────
describe('QuizPulse — Host Flow', () => {
  it('shows the room code after opening a session', () => {
    cy.visit('/?hostMode=true&quizId=demo-quiz-001');
    cy.get('.big-room-code', { timeout: 6000 }).should('be.visible');
  });

  it('start quiz button is visible when session is ready', () => {
    cy.visit('/?hostMode=true&quizId=demo-quiz-001');
    cy.get('button').contains('Start Quiz', { timeout: 6000 }).should('be.visible');
  });
});
