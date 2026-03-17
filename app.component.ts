import { Component } from '@angular/core';

@Component({
  selector: 'app-root',
  template: `
    <nb-layout>
      <nb-layout-column>
        <!-- Demo page showing how to embed QuizPulse anywhere -->
        <div style="padding: 2rem;">
          <h2 style="margin-bottom: 1rem;">QuizPulse — Embed Demo</h2>

          <!-- ✅ THIS IS ALL YOU NEED TO EMBED THE QUIZ ENGINE ANYWHERE IN COMMUDLE -->
          <commudle-quiz
            [quizId]="demoQuizId"
            [hostMode]="false">
          </commudle-quiz>
        </div>
      </nb-layout-column>
    </nb-layout>
  `,
})
export class AppComponent {
  demoQuizId = 'demo-quiz-001';
}
