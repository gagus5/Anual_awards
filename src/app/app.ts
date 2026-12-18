import { Component, OnInit, inject, signal } from '@angular/core';
import { Api, LABELS } from './api';
import { Vot1 } from './vot1';
import { Res1 } from './res1';
import { Vot2 } from './vot2';
import { Res2 } from './res2';
import { Admin } from './admin';

@Component({
  selector: 'app-root', imports: [Vot1, Res1, Vot2, Res2, Admin],
  template: `
  <canvas id="fx"></canvas>
  <header><h1>Conclave Awards</h1><p>Los premios que solo entienden los del conclave</p></header>
  @if (api.me(); as me) {
    <nav>
      @for (t of api.tabs(); track t) { <button [class.on]="t === api.current()" (click)="api.tab.set(t)">{{ labels[t] }}</button> }
      <button (click)="api.logout()">Salir ({{ me.name }})</button>
    </nav>
    <main>
      @switch (api.current()) {
        @case ('votacion_1') { <app-vot1 /> }
        @case ('resultado_1') { <app-res1 /> }
        @case ('votacion_2') { <app-vot2 /> }
        @case ('resultado_2') { <app-res2 /> }
        @case ('admin') { <app-admin /> }
        @default { <div class="card"><h2>Todo en silencio</h2><p class="d">Ninguna sección está abierta ahora mismo. Vuelve más tarde.</p></div> }
      }
    </main>
  } @else {
    <main><div class="card">
      <h2>Entra al conclave</h2><p class="d">Pega el código personal que te dieron.</p>
      <input #inp type="password" placeholder="Tu código de 32 caracteres" autocomplete="off" spellcheck="false" maxlength="32" (keydown.enter)="enter(inp.value)">
      <button class="btn" [disabled]="busy()" (click)="enter(inp.value)">Entrar</button>
      <p class="msg err">{{ err() }}</p>
    </div></main>
  }`,
})
export class App implements OnInit {
  api = inject(Api);
  labels = LABELS;
  err = signal(''); busy = signal(false);
  ngOnInit() { const c = this.api.saved(); if (c) this.enter(c, true); }
  async enter(code: string, silent = false) {
    code = code.trim(); if (!code) return;
    this.busy.set(true); this.err.set('');
    try { await this.api.login(code); }
    catch (e) { const m = (e as Error).message; if (!silent || /válido/.test(m)) this.err.set(/válido/.test(m) ? 'Código no válido.' : 'No se pudo conectar. Inténtalo de nuevo.'); }
    this.busy.set(false);
  }
}
