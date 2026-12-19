import { Component, OnInit, inject, signal } from '@angular/core';
import { Api, MediaItem, group } from './api';
import { Media } from './media';

@Component({
  selector: 'app-res1', imports: [Media],
  template: `
  @if (err()) { <div class="alert alert-danger">{{ err() }}</div> }
  @for (c of api.cats(); track c.id) {
    <div class="card mb-3"><div class="card-body">
      <h2>{{ c.name }}</h2>
      <ul class="list-group list-group-flush">
        @for (r of rows()[c.id] ?? []; track r.nominee) { <li class="list-group-item">{{ r.nominee }}</li> } @empty { <li class="list-group-item text-body-secondary">Sin nominaciones</li> }
      </ul>
      <app-media [items]="media()[c.id] ?? []" />
    </div></div>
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
