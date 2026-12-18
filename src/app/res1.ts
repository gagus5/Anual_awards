import { Component, OnInit, inject, signal } from '@angular/core';
import { Api, MediaItem, group } from './api';
import { Media } from './media';

@Component({
  selector: 'app-res1', imports: [Media],
  template: `
  @if (err()) { <p class="msg err">{{ err() }}</p> }
  @for (c of api.cats(); track c.id) {
    <div class="card"><h2>{{ c.name }}</h2>
      <ul class="list">
        @for (r of rows()[c.id] ?? []; track r.nominee) { <li>{{ r.nominee }}</li> } @empty { <li>Sin nominaciones</li> }
      </ul>
      <app-media [items]="media()[c.id] ?? []" /></div>
  }`,
})
export class Res1 implements OnInit {
  api = inject(Api);
  rows = signal<Record<number, { category_id: number; nominee: string }[]>>({});
  media = signal<Record<number, MediaItem[]>>({});
  err = signal('');
  async ngOnInit() {
    try {
      this.rows.set(group(await this.api.rpc('results_1') ?? [], 'category_id'));
      this.media.set(group(await this.api.rpc<MediaItem[]>('get_media', { p_result: 1 }) ?? [], 'category_id'));
    } catch (e) { this.err.set((e as Error).message); }
  }
}
