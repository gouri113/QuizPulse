import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { HttpClientModule } from '@angular/common/http';
import { StoreModule } from '@ngrx/store';
import { EffectsModule } from '@ngrx/effects';
import { StoreDevtoolsModule } from '@ngrx/store-devtools';
import { NbThemeModule, NbLayoutModule, NbToastrModule } from '@nebular/theme';

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { QuizEngineModule } from './quiz-engine/quiz-engine.module';
import { quizReducer } from './quiz-engine/store/quiz.reducer';
import { QuizEffects } from './quiz-engine/store/quiz.effects';

@NgModule({
  declarations: [AppComponent],
  imports: [
    BrowserModule,
    BrowserAnimationsModule,
    HttpClientModule,
    AppRoutingModule,
    QuizEngineModule,

    // Nebular UI (Commudle's design system)
    NbThemeModule.forRoot({ name: 'dark' }),
    NbLayoutModule,
    NbToastrModule.forRoot(),

    // NgRx State Management
    StoreModule.forRoot({ quiz: quizReducer }),
    EffectsModule.forRoot([QuizEffects]),
    StoreDevtoolsModule.instrument({
      maxAge: 25,
      logOnly: false,
    }),
  ],
  bootstrap: [AppComponent],
})
export class AppModule {}
