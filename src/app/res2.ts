import { Component, OnDestroy, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { Api, MediaItem, group, mediaBy, mkey } from './api';
import { Art } from './art';
import { Carousel } from './carousel';
import { confetti } from './confetti';
import { Viewer } from './viewer';

interface Row { category_id: number; name: string; votes: number; fixed: boolean; }

@Component({
  selector: 'app-res2', imports: [Art, Carousel, Viewer],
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
      @let s = r[0].fixed ? 3 : (step()[c.id] ?? 0);
      <h2 class="hero">{{ c.name }}</h2>
      <p class="sub">{{ c.description }}</p>
      @if (s === 0) { <button class="btn btn-primary btn-lg mb-4" (click)="reveal(c.id)">Revelar ganador</button> }
      @else if (r[0].fixed && songs()[c.id]) { <button class="btn btn-outline-primary mb-4" (click)="playSong(c.id)">🎵 Reproducir canción</button> }
      @for (cc of [c]; track cc.id) {
        <app-carousel>
          @for (x of sorted(r); track x.name) {
            <div class="car-item">
              <div class="fcard" [class.win]="s === 3 && x.name === r[0].name" [class.lost]="s === 3 && x.name !== r[0].name">
                <app-art [name]="x.name" [items]="items(c.id, x.name)" (open)="viewer.set({ cat: c.id, name: x.name })">
                  @if (s === 3) {
                    <span class="tag">{{ x.name === r[0].name ? 'Ganador' : 'Votación cerrada' }}@if (!x.fixed) { <b class="votes" [attr.aria-label]="x.votes + ' votos'">🗳 {{ x.votes }}</b> }</span>
                  }
                </app-art>
                <strong>{{ x.name }}</strong>
              </div>
            </div>
          }
        </app-carousel>
      }
    }
  } @else if (!err()) { <p class="text-body-secondary">Aún no hay finalistas.</p> }

  @if (playing(); as p) {
    <div class="position-fixed bottom-0 end-0 m-3 p-2 rounded border bg-body shadow" style="width:min(360px,calc(100vw - 2rem));z-index:1850" role="region" aria-label="Música de la revelación">
      <div class="d-flex justify-content-between align-items-center" [class.mb-2]="!!embed()">
        <small class="text-body-secondary">🎵 Sonando</small>
        <button type="button" class="btn btn-sm btn-outline-secondary" (click)="stopSong()" aria-label="Parar la música">✕</button>
      </div>
      @if (embed(); as e) {
        <iframe [src]="e.src" width="100%" [attr.height]="e.h" style="border:0;border-radius:12px" allow="autoplay; encrypted-media; fullscreen"
                referrerpolicy="strict-origin-when-cross-origin" title="Música de la revelación"></iframe>
      }
    </div>
  }

  @if (viewer(); as vw) { <app-viewer [title]="vw.name" [items]="items(vw.cat, vw.name)" (closed)="viewer.set(null)" /> }`,
})
export class Res2 implements OnInit, OnDestroy {
  api = inject(Api);
  private san = inject(DomSanitizer);
  songs = signal<Record<number, { provider: string; ref: string }>>({});
  playing = signal<{ provider: string; ref: string } | null>(null);
  private audio?: HTMLAudioElement;
  // YouTube y Spotify se incrustan con una dirección construida solo a partir de un identificador ya validado
  embed = computed(() => {
    const p = this.playing();
    if (p?.provider === 'youtube' && /^[A-Za-z0-9_-]{11}$/.test(p.ref))
      return { src: this.san.bypassSecurityTrustResourceUrl(`https://www.youtube-nocookie.com/embed/${p.ref}?autoplay=1&rel=0&playsinline=1`), h: 200 };
    if (p?.provider === 'spotify' && /^(track|album|playlist|episode|show|artist)\/[A-Za-z0-9]{22}$/.test(p.ref))
      return { src: this.san.bypassSecurityTrustResourceUrl(`https://open.spotify.com/embed/${p.ref}?utm_source=generator&theme=0`), h: 152 };
    return null;
  });
  constructor() { effect(() => { this.idx(); this.view(); untracked(() => this.stopSong()); }); }   // al cambiar de categoría se para la música
  ngOnDestroy() { this.stopSong(); }
  playSong(cat: number) {
    const s = this.songs()[cat]; if (!s) return;
    this.stopSong();
    if (s.provider === 'mp3') { this.audio = new Audio(this.api.mediaUrl(s.ref)); this.audio.play().catch(() => {}); }
    this.playing.set(s);
  }
  stopSong() { this.audio?.pause(); this.audio = undefined; if (this.playing()) this.playing.set(null); }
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
      try { const sg = await this.api.rpc<{ category_id: number; provider: string; ref: string }[]>('get_songs'); this.songs.set(Object.fromEntries((sg ?? []).map(x => [x.category_id, x]))); } catch { /* sin canciones.sql */ }
    } catch (e) { this.err.set((e as Error).message); }
  }
  reveal(id: number) {
    this.step.update(s => ({ ...s, [id]: 3 }));
    this.playSong(id);
    setTimeout(confetti, 400);
  }
}