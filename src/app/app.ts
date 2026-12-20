import { Component, OnInit, inject, signal } from '@angular/core';
import { Api, LABELS } from './api';
import { Vot1 } from './vot1';
import { Res1 } from './res1';
import { Vot2 } from './vot2';
import { Res2 } from './res2';
import { Admin } from './admin';
import { Medios } from './medios';
import { Usuarios } from './usuarios';

@Component({
  selector: 'app-root', imports: [Vot1, Res1, Vot2, Res2, Admin, Usuarios, Medios],
  template: `
  <canvas id="fx"></canvas>
  <header class="text-center pt-5 pb-3">
    <h1 class="brand">Conclave Awards</h1>
    <p class="text-body-secondary mb-0">Los premios que solo entienden los del conclave</p>
  </header>
  @if (api.me(); as me) {
    <nav class="nav nav-pills justify-content-center flex-wrap gap-2 py-3 px-2">
      @for (t of api.tabs(); track t) {
        <button class="nav-link border" [class.active]="t === api.current()" (click)="api.tab.set(t)">{{ labels[t] }}</button>
      }
      <button class="btn btn-outline-secondary rounded-pill" (click)="api.logout()">Salir ({{ me.name }})</button>
    </nav>
    <main class="container pb-5">
      @switch (api.current()) {
        @case ('votacion_1') { <app-vot1 /> }
        @case ('resultado_1') { <app-res1 /> }
        @case ('votacion_2') { <app-vot2 /> }
        @case ('resultado_2') { <app-res2 /> }
        @case ('admin') { <app-admin /> }
        @case ('usuarios') { <app-usuarios /> }
        @case ('medios') { <app-medios /> }
        @default { <div class="card"><div class="card-body"><h2>Todo en silencio</h2><p class="text-body-secondary mb-0">Ninguna sección está abierta ahora mismo. Vuelve más tarde.</p></div></div> }
      }
    </main>
  } @else {
    <main class="container pb-5" style="max-width:520px">
      <div class="card"><div class="card-body p-4">
        <h2>Entra al conclave</h2>
        <p class="text-body-secondary">Pega el código personal que te dieron.</p>
        <div class="input-group">
          <input #inp class="form-control form-control-lg" [type]="visible() ? 'text' : 'password'" placeholder="Tu código de acceso" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="128" aria-label="Código de acceso" (input)="len.set(inp.value.length)" (keydown.enter)="enter(inp.value)">
          <button type="button" class="btn btn-outline-secondary" (click)="visible.set(!visible())" [attr.aria-pressed]="visible()" [attr.aria-label]="visible() ? 'Ocultar código' : 'Mostrar código'">{{ visible() ? '🙈' : '👁' }}</button>
        </div>
        <div class="form-text">{{ len() }} caracteres</div>
        <button class="btn btn-primary btn-lg w-100 mt-3" [disabled]="busy()" (click)="enter(inp.value)">Entrar</button>
        @if (api.expired()) { <div class="alert alert-warning mt-3 mb-0 py-2" role="status">Tu sesión ha caducado (30 minutos). Vuelve a introducir tu código.</div> }
        @if (api.blocked()) { <div class="alert alert-danger mt-3 mb-0 py-2" role="alert">Tu código ya no es válido: lo han deshabilitado o cambiado. Habla con un admin.</div> }
        @if (err()) { <div class="alert alert-danger mt-3 mb-0 py-2" role="alert">{{ err() }}</div> }
      </div></div>
    </main>
  }`,
})
export class App implements OnInit {
  api = inject(Api);
  labels = LABELS;
  err = signal(''); busy = signal(false); visible = signal(false); len = signal(0);
  ngOnInit() {
    const c = this.api.saved(); if (c) this.enter(c, true, false);
    document.addEventListener('visibilitychange', () => this.api.checkExpiry());
    setInterval(() => { this.api.checkExpiry(); if (this.api.me()) this.api.refresh(); }, 30000);   // caducidad y apertura de resultados
  }
  async enter(code: string, silent = false, renew = true) {
    code = code.trim(); if (!code) return;
    this.busy.set(true); this.err.set('');
    try { await this.api.login(code, renew); }
    catch (e) { const m = (e as Error).message; if (!silent || /válido|deshabilitado/.test(m)) this.err.set(/deshabilitado/.test(m) ? 'Este código está deshabilitado. Habla con un admin.' : /válido/.test(m) ? 'Código no válido.' : `No se pudo conectar: ${m}`); }
    this.busy.set(false);
  }
}