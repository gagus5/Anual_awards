import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Api, MediaItem, group, mediaBy, mkey } from './api';
import { Art } from './art';
import { confetti } from './confetti';
import { Viewer } from './viewer';

interface Row { category_id: number; name: string; votes: number; }

@Component({
  selector: 'app-res2', imports: [Art, Viewer],
  template: `
  @if (err()) { <div class="alert alert-danger">{{ err() }}</div> }
  @if (cats().length) {
    <div class="gbar d-flex flex-wrap align-items-center justify-content-between gap-2 rounded px-3 py-2 mt-2">
      <button class="btn btn-link" [disabled]="view() === 'all' || idx() === 0" (click)="idx.set(idx() - 1)">← Anterior</button>
      <button class="btn btn-link big" (click)="view.set(view() === 'all' ? 'cat' : 'all')">{{ view() === 'all' ? 'Volver' : 'Ver todas las categorías' }}</button>
      <button class="btn btn-link" [disabled]="view() === 'all' || idx() === cats().length - 1" (click)="idx.set(idx() + 1)">Siguiente →</button>
    </div>
    @if (view() === 'all') {
      <div class="list-group mt-3">
        @for (c of cats(); track c.id; let i = $index) {
          <button class="list-group-item list-group-item-action" (click)="idx.set(i); view.set('cat')">{{ c.name }}</button>
        }
      </div>
    } @else {
      @let c = cats()[idx()];
      @let r = rows()[c.id];
      @let s = step()[c.id] ?? 0;
      <h2 class="hero">{{ c.name }}</h2>
      <p class="sub">{{ c.description }}</p>
      @if (s === 0) { <button class="btn btn-primary btn-lg mb-4" (click)="reveal(c.id)">Revelar ganador</button> }
      @else {
        <div class="podium">
          @if (r[1]) { <div class="step" [class.hide]="s < 2"><div class="nm">{{ r[1].name }}</div><div class="bar" [style.height.px]="s >= 2 ? 140 : 0">🥈</div></div> }
          <div class="step w" [class.hide]="s < 3"><div class="nm">{{ r[0].name }}</div><div class="bar" [style.height.px]="s >= 3 ? 190 : 0">🥇</div></div>
          @if (r[2]) { <div class="step" [class.hide]="s < 1"><div class="nm">{{ r[2].name }}</div><div class="bar" [style.height.px]="s >= 1 ? 100 : 0">🥉</div></div> }
        </div>
      }
      <div class="row row-cols-2 row-cols-md-4 g-3 mt-2">
        @for (x of sorted(r); track x.name) {
          <div class="col">
            <div class="fcard" [class.win]="s === 3 && x.name === r[0].name" [class.lost]="s === 3 && x.name !== r[0].name">
              <app-art [name]="x.name" [items]="items(c.id, x.name)" (open)="viewer.set({ cat: c.id, name: x.name })">
                @if (s === 3) { <span class="tag">{{ x.name === r[0].name ? 'Ganador' : 'Votación cerrada' }}</span> }
              </app-art>
              <strong>{{ x.name }}</strong>
            </div>
          </div>
        }
      </div>
    }
  } @else if (!err()) { <p class="text-body-secondary">Aún no hay finalistas.</p> }

  @if (viewer(); as vw) { <app-viewer [title]="vw.name" [items]="items(vw.cat, vw.name)" (closed)="viewer.set(null)" /> }`,
})
export class Res2 implements OnInit {
  api = inject(Api);
  rows = signal<Record<number, Row[]>>({});
  media = signal<Record<string, MediaItem[]>>({});
  step = signal<Record<number, number>>({});
  idx = signal(0);
  view = signal<'cat' | 'all'>('cat');
  viewer = signal<{ cat: number; name: string } | null>(null);
  err = signal('');
  cats = computed(() => this.api.cats().filter(c => this.rows()[c.id]?.length));
  items(cat: number, name: string): MediaItem[] { return this.media()[mkey(cat, name)] ?? []; }
  // Orden alfabético: así la posición de las tarjetas no revela al ganador antes de tiempo
  sorted(r: Row[]) { return [...r].sort((a, b) => a.name.localeCompare(b.name, 'es')); }

  async ngOnInit() {
    try {
      this.rows.set(group(await this.api.rpc<Row[]>('results_2') ?? [], 'category_id'));
      this.media.set(mediaBy(await this.api.rpc<MediaItem[]>('get_media', { p_result: 2 }) ?? []));
    } catch (e) { this.err.set((e as Error).message); }
  }
  reveal(id: number) {
    [1, 2, 3].forEach((n, i) => setTimeout(() => {
      this.step.update(s => ({ ...s, [id]: n }));
      if (n === 3) setTimeout(confetti, 900);
    }, i * 1600));
  }
}
