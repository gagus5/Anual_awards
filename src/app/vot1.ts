import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from './api';

@Component({
  selector: 'app-vot1', imports: [FormsModule],
  template: `
  @for (c of api.cats(); track c.id) {
    <div class="card">
      <h2>{{ c.name }}</h2>
      <p class="d">{{ c.description || 'Hasta 4 nominados, mínimo 1.' }}</p>
      @for (i of idx; track i) {
        <input type="text" maxlength="80" [placeholder]="i ? 'Opcional' : 'Obligatorio'" [(ngModel)]="v[c.id][i]">
      }
      <button class="btn" (click)="save(c.id)">Guardar nominaciones</button>
      <p class="msg" [class.err]="msg()[c.id]?.e" [class.ok]="msg()[c.id] && !msg()[c.id].e">{{ msg()[c.id]?.t }}</p>
    </div>
  }`,
})
export class Vot1 implements OnInit {
  api = inject(Api);
  idx = [0, 1, 2, 3];
  v: Record<number, string[]> = {};
  msg = signal<Record<number, { t: string; e: boolean }>>({});
  constructor() { for (const c of this.api.cats()) this.v[c.id] = ['', '', '', '']; }
  async ngOnInit() {
    const rows = await this.api.rpc<{ category_id: number; nominee: string }[]>('my_nominations');
    const seen: Record<number, number> = {};
    for (const r of rows ?? []) { const n = seen[r.category_id] ?? 0; if (n < 4 && this.v[r.category_id]) this.v[r.category_id][n] = r.nominee; seen[r.category_id] = n + 1; }
  }
  async save(cat: number) {
    const names = this.v[cat].map(s => s.trim()).filter(Boolean);
    if (!names.length) return this.set(cat, 'Nomina al menos a uno.', true);
    try { await this.api.rpc('submit_nominations', { cat, names }); this.set(cat, 'Guardado', false); }
    catch (e) { this.set(cat, (e as Error).message, true); }
  }
  private set(c: number, t: string, e: boolean) { this.msg.update(m => ({ ...m, [c]: { t, e } })); }
}
