import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Api, MediaItem, group, mediaBy, mkey } from './api';
import { Art } from './art';
import { Carousel } from './carousel';
import { Viewer } from './viewer';

interface Fin { id: number; category_id: number; name: string; }

@Component({
  selector: 'app-vot2', imports: [Art, Carousel, Viewer],
  template: `
  @if (cats().length) {
    <div class="gbar d-flex flex-wrap align-items-center justify-content-between gap-2 rounded px-3 py-2 mt-2">
      <button class="btn btn-link" [disabled]="view() === 'all' || idx() === 0" (click)="idx.set(idx() - 1)">← Anterior</button>
      <button class="btn btn-link big" (click)="view.set(view() === 'all' ? 'cat' : 'all')">{{ view() === 'all' ? 'Volver' : 'Ver todas las categorías' }}</button>
      <button class="btn btn-link" [disabled]="view() === 'all' || idx() === cats().length - 1" (click)="idx.set(idx() + 1)">Siguiente →</button>
      <span class="cast">Tus votos <b>{{ mineCount() }}/{{ cats().length }}</b> · Han votado <b>{{ prog().done }}/{{ prog().total }}</b></span>
    </div>
    @if (prog().open) {
      <div class="alert alert-warning d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3 mb-0" role="status">
        <span>La votación está cerrada: los resultados ya están publicados.</span>
        <button class="btn btn-sm btn-primary" (click)="goResults()">Ver resultados</button>
      </div>
    }
    @if (view() === 'all') {
      <div class="list-group mt-3">
        @for (c of cats(); track c.id; let i = $index) {
          <button class="list-group-item list-group-item-action d-flex justify-content-between" (click)="idx.set(i); view.set('cat')"><span>{{ c.name }}</span><span>{{ mine()[c.id] ? '✓ Votado' : 'Pendiente' }}</span></button>
        }
      </div>
    } @else {
      @let c = cats()[idx()];
      <h2 class="hero">{{ c.name }}</h2>
      <p class="sub">{{ c.description }}</p>
      @for (cc of [c]; track cc.id) {
        <app-carousel>
          @for (f of fin()[c.id]; track f.id) {
            <div class="car-item">
              <div class="fcard" [class.sel]="mine()[c.id] === f.id" [class.dim]="mine()[c.id] && mine()[c.id] !== f.id">
                <app-art [name]="f.name" [items]="items(f)" (open)="viewer.set(f)" />
                <strong>{{ f.name }}</strong>
                <button type="button" class="btn w-100 mt-2 text-uppercase fw-semibold" [class.btn-primary]="mine()[c.id] === f.id" [class.btn-outline-primary]="mine()[c.id] !== f.id"
                        [attr.aria-pressed]="mine()[c.id] === f.id" [disabled]="prog().open" (click)="vote(c.id, f.id)">{{ mine()[c.id] === f.id ? '✓ Tu voto' : 'Votar' }}</button>
              </div>
            </div>
          }
        </app-carousel>
      }
      @if (msg().t) { <div class="form-text mt-3" [class.text-danger]="msg().e" [class.text-primary]="!msg().e">{{ msg().t }}</div> }
    }
  } @else { <p class="text-body-secondary">Aún no hay finalistas.</p> }

  @if (viewer(); as vw) {
    <app-viewer [title]="vw.name" [items]="items(vw)" [voteLabel]="prog().open ? null : (mine()[vw.category_id] === vw.id ? '✓ Tu voto' : 'Votar')"
                (closed)="viewer.set(null)" (vote)="voteFromViewer(vw)" />
  }`,
})
export class Vot2 implements OnInit {
  api = inject(Api);
  fin = signal<Record<number, Fin[]>>({});
  mine = signal<Record<number, number>>({});
  media = signal<Record<string, MediaItem[]>>({});
  prog = signal({ done: 0, total: 0, open: false });
  msg = signal({ t: '', e: false });
  idx = signal(0);
  view = signal<'cat' | 'all'>('cat');
  viewer = signal<Fin | null>(null);
  cats = computed(() => this.api.cats().filter(c => this.fin()[c.id]?.length));
  mineCount = computed(() => this.cats().filter(c => this.mine()[c.id]).length);
  items(f: Fin): MediaItem[] { return this.media()[mkey(f.category_id, f.name)] ?? []; }

  async ngOnInit() {
    const [f, v] = await Promise.all([this.api.rpc<Fin[]>('voting_finalists'), this.api.rpc<{ category_id: number; finalist_id: number }[]>('my_votes')]);
    this.fin.set(group(f ?? [], 'category_id'));
    this.mine.set(Object.fromEntries((v ?? []).map(x => [x.category_id, x.finalist_id])));
    try { this.media.set(mediaBy(await this.api.rpc<MediaItem[]>('get_media', { p_result: 0 }) ?? [])); } catch { /* sin media_votacion.sql */ }
    await this.progress(false);
  }
  // Solo se redirige a los resultados si ESTE voto es el que los abre (el último de todos).
  private async progress(afterVote: boolean) {
    try {
      const was = this.prog().open;
      const p = await this.api.rpc<{ done: number; total: number; open: boolean }>('vote_progress');
      this.prog.set(p);
      if (afterVote && p.open && !was) await this.goResults();
    } catch { /* ignorar */ }
  }
  async goResults() { await this.api.refresh(); this.api.tab.set('resultado_2'); }
  async vote(cat: number, fin: number) {
    try {
      await this.api.rpc('cast_vote', { cat, fin });
      this.mine.update(m => ({ ...m, [cat]: fin }));
      this.msg.set({ t: 'Voto guardado', e: false });
      await this.progress(true);
    } catch (e) { this.msg.set({ t: (e as Error).message, e: true }); }
  }
  async voteFromViewer(f: Fin) { await this.vote(f.category_id, f.id); this.viewer.set(null); }
}