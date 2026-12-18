import { Component, OnInit, inject, signal } from '@angular/core';
import { Api, group } from './api';

interface Fin { id: number; category_id: number; name: string; }
@Component({
  selector: 'app-vot2',
  template: `
  @for (c of api.cats(); track c.id) {
    @if (fin()[c.id]; as list) {
      <div class="card">
        <h2>{{ c.name }}</h2>
        <p class="d">Un voto por categoría. Puedes cambiarlo mientras esté abierta.</p>
        @for (f of list; track f.id) {
          <label class="opt"><input type="radio" [name]="'c' + c.id" [checked]="mine()[c.id] === f.id" (change)="vote(c.id, f.id)">{{ f.name }}</label>
        }
        <p class="msg" [class.err]="msg()[c.id]?.e" [class.ok]="msg()[c.id] && !msg()[c.id].e">{{ msg()[c.id]?.t }}</p>
      </div>
    }
  } @empty { <p class="msg">Aún no hay finalistas.</p> }`,
})
export class Vot2 implements OnInit {
  api = inject(Api);
  fin = signal<Record<number, Fin[]>>({});
  mine = signal<Record<number, number>>({});
  msg = signal<Record<number, { t: string; e: boolean }>>({});
  async ngOnInit() {
    const [f, v] = await Promise.all([this.api.rpc<Fin[]>('get_finalists'), this.api.rpc<{ category_id: number; finalist_id: number }[]>('my_votes')]);
    this.fin.set(group(f ?? [], 'category_id'));
    this.mine.set(Object.fromEntries((v ?? []).map(x => [x.category_id, x.finalist_id])));
  }
  async vote(cat: number, fin: number) {
    try { await this.api.rpc('cast_vote', { cat, fin }); this.mine.update(m => ({ ...m, [cat]: fin })); this.msg.update(m => ({ ...m, [cat]: { t: 'Voto guardado', e: false } })); }
    catch (e) { this.msg.update(m => ({ ...m, [cat]: { t: (e as Error).message, e: true } })); }
  }
}
