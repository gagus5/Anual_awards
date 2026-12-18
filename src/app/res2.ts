import { Component, OnInit, inject, signal } from '@angular/core';
import { Api, MediaItem, group } from './api';
import { Media } from './media';
import { confetti } from './confetti';

interface Row { category_id: number; name: string; votes: number; }
@Component({
  selector: 'app-res2', imports: [Media],
  template: `
  @if (err()) { <p class="msg err">{{ err() }}</p> }
  @for (c of api.cats(); track c.id) {
    @if (rows()[c.id]; as r) {
      @let s = step()[c.id] ?? 0;
      <div class="card">
        <h2>{{ c.name }}</h2>
        <div class="podium">
          @if (r[1]) { <div class="step" [class.hide]="s < 2"><div class="nm">{{ r[1].name }}</div><div class="bar" [style.height.px]="s >= 2 ? 140 : 0">🥈</div></div> }
          <div class="step w" [class.hide]="s < 3"><div class="nm">{{ r[0].name }}</div><div class="bar" [style.height.px]="s >= 3 ? 190 : 0">🥇</div></div>
          @if (r[2]) { <div class="step" [class.hide]="s < 1"><div class="nm">{{ r[2].name }}</div><div class="bar" [style.height.px]="s >= 1 ? 100 : 0">🥉</div></div> }
        </div>
        @if (r[3]) { <p class="fourth">4.º · {{ r[3].name }}</p> }
        @if (s === 3) { <app-media [items]="media()[c.id] ?? []" /> }
        @if (s === 0) { <button class="btn" (click)="reveal(c.id)">Revelar podio</button> }
      </div>
    }
  } @empty { <p class="msg">Aún no hay finalistas.</p> }`,
})
export class Res2 implements OnInit {
  api = inject(Api);
  rows = signal<Record<number, Row[]>>({});
  media = signal<Record<number, MediaItem[]>>({});
  step = signal<Record<number, number>>({});
  err = signal('');
  async ngOnInit() {
    try {
      this.rows.set(group(await this.api.rpc<Row[]>('results_2') ?? [], 'category_id'));
      this.media.set(group(await this.api.rpc<MediaItem[]>('get_media', { p_result: 2 }) ?? [], 'category_id'));
    } catch (e) { this.err.set((e as Error).message); }
  }
  reveal(id: number) {
    [1, 2, 3].forEach((n, i) => setTimeout(() => {
      this.step.update(s => ({ ...s, [id]: n }));
      if (n === 3) setTimeout(confetti, 900);
    }, i * 1600));
  }
}
