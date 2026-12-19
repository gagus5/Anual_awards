import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, LABELS, group } from './api';

interface Prog { done: number; total: number; manual: boolean; all: boolean; open: boolean; }

@Component({
  selector: 'app-admin', imports: [FormsModule],
  template: `
  <div class="card mb-3"><div class="card-body">
    <h2>Secciones visibles</h2><p class="text-body-secondary">Activa o desactiva cada apartado.</p>
    @for (k of keys; track k) {
      <div class="form-check form-switch fs-5 mb-2">
        <input class="form-check-input" type="checkbox" role="switch" [id]="'sw' + k" [checked]="isOn(k)" (change)="toggle(k, $event)">
        <label class="form-check-label" [for]="'sw' + k">{{ k === 'resultado_2' ? 'Ganadores (forzar publicación)' : labels[k] }}</label>
      </div>
    }
    @if (perr()) { <div class="text-danger small">{{ perr() }}</div> }
    @if (prog(); as p) {
      <div class="alert mt-3 mb-0 py-2" [class.alert-warning]="p.manual" [class.alert-success]="!p.manual && p.all" [class.alert-secondary]="!p.manual && !p.all" role="status">
        Han votado en todas las categorías <b>{{ p.done }}/{{ p.total }}</b> personas.
        @if (p.manual) { El interruptor «Ganadores» está <b>activado</b>: los ganadores se ven aunque falte gente. Desactívalo para que esperen a que voten todos. }
        @else if (p.all) { Han votado todos: los ganadores se publican solos. }
        @else { Los ganadores se publicarán solos cuando voten todos. }
      </div>
    }
  </div></div>
  @for (c of api.cats(); track c.id) {
    <div class="card mb-3"><div class="card-body">
      <h2>{{ c.name }}</h2>
      <p class="text-body-secondary small">{{ summary(c.id) }}</p>
      <datalist [id]="'dl' + c.id">@for (x of cand()[c.id] ?? []; track x.nominee) { <option [value]="x.nominee">{{ x.n }} nominaciones</option> }</datalist>
      @for (i of idx; track i) { <input type="text" class="form-control mb-2" maxlength="80" [attr.list]="'dl' + c.id" [placeholder]="'Finalista ' + (i + 1)" [(ngModel)]="v[c.id][i]"> }
      <button class="btn btn-primary mt-1" (click)="save(c.id)">Guardar finalistas</button>
      @if (msg()[c.id]; as m) { <div class="form-text mt-2" [class.text-danger]="m.e" [class.text-primary]="!m.e">{{ m.t }}</div> }
    </div></div>
  }`,
})
export class Admin implements OnInit {
  api = inject(Api);
  labels = LABELS; idx = [0, 1, 2, 3];
  keys = ['votacion_1', 'resultado_1', 'votacion_2', 'resultado_2'];
  cand = signal<Record<number, { nominee: string; n: number }[]>>({});
  prog = signal<Prog | null>(null);
  v: Record<number, string[]> = {};
  msg = signal<Record<number, { t: string; e: boolean }>>({});
  perr = signal('');
  constructor() { for (const c of this.api.cats()) this.v[c.id] = ['', '', '', '']; }
  async ngOnInit() {
    const [cd, fi] = await Promise.all([this.api.rpc<any[]>('admin_candidates'), this.api.rpc<any[]>('get_finalists')]);
    this.cand.set(group(cd ?? [], 'category_id'));
    const seen: Record<number, number> = {};
    for (const f of fi ?? []) { const n = seen[f.category_id] ?? 0; if (n < 4 && this.v[f.category_id]) this.v[f.category_id][n] = f.name; seen[f.category_id] = n + 1; }
    await this.loadProg();
  }
  private async loadProg() { try { this.prog.set(await this.api.rpc<Prog>('vote_progress')); } catch { this.prog.set(null); } }
  // «Ganadores» muestra el interruptor manual real, no el estado mezclado con el recuento automático
  isOn(k: string) { return k === 'resultado_2' && this.prog() ? this.prog()!.manual : !!this.api.pages()[k]; }
  summary(id: number) { return (this.cand()[id] ?? []).slice(0, 8).map(x => `${x.nominee} (${x.n})`).join(' · ') || 'Sin nominaciones aún'; }
  async toggle(k: string, ev: Event) {
    const el = ev.target as HTMLInputElement;
    try {
      this.perr.set(''); await this.api.setPage(k, el.checked);
      await this.api.refresh(); await this.loadProg();
    } catch (e) { el.checked = !el.checked; this.perr.set((e as Error).message); }
  }
  async save(cat: number) {
    try { await this.api.rpc('admin_set_finalists', { cat, names: this.v[cat].map(s => s.trim()).filter(Boolean) }); this.msg.update(m => ({ ...m, [cat]: { t: 'Guardado', e: false } })); await this.loadProg(); }
    catch (e) { this.msg.update(m => ({ ...m, [cat]: { t: (e as Error).message, e: true } })); }
  }
}