import { Component, ElementRef, HostListener, OnDestroy, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { Api, MediaItem, group } from './api';

interface Fin { id: number; category_id: number; name: string; }
const key = (s: string) => s.trim().toLowerCase();
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

@Component({
  selector: 'app-vot2',
  template: `
  @if (cats().length) {
    <div class="gbar">
      <button class="lnk" [disabled]="view() === 'all' || idx() === 0" (click)="idx.set(idx() - 1)">← Anterior</button>
      <button class="lnk big" (click)="view.set(view() === 'all' ? 'cat' : 'all')">{{ view() === 'all' ? 'Volver' : 'Ver todas las categorías' }}</button>
      <button class="lnk" [disabled]="view() === 'all' || idx() === cats().length - 1" (click)="idx.set(idx() + 1)">Siguiente →</button>
      <span class="cast">Tus votos <b>{{ mineCount() }}/{{ cats().length }}</b> · Han votado <b>{{ prog().done }}/{{ prog().total }}</b></span>
    </div>
    @if (view() === 'all') {
      @for (c of cats(); track c.id; let i = $index) {
        <button class="opt allrow" (click)="idx.set(i); view.set('cat')"><span>{{ c.name }}</span><span>{{ mine()[c.id] ? '✓ Votado' : 'Pendiente' }}</span></button>
      }
    } @else {
      @let c = cats()[idx()];
      <h2 class="hero">{{ c.name }}</h2>
      <p class="sub">{{ c.description }}</p>
      <div class="cards">
        @for (f of fin()[c.id]; track f.id) {
          <div class="fcard" [class.sel]="mine()[c.id] === f.id" [class.dim]="mine()[c.id] && mine()[c.id] !== f.id">
            <button type="button" class="art" [class.nocv]="!cover(f)" [disabled]="!items(f).length"
                    (mouseenter)="hover($event, true)" (mouseleave)="hover($event, false)" (focus)="hover($event, true)" (blur)="hover($event, false)"
                    (click)="open(f)" [attr.aria-label]="items(f).length ? 'Ver contenido de ' + f.name : f.name">
              @if (cover(f); as img) { <img class="cv" [src]="api.mediaUrl(img.path)" alt=""> }
              @else if (!clip(f)) { <span class="ini">{{ f.name.charAt(0) }}</span> }
              @if (clip(f); as cl) {
                <video class="pv" muted loop playsinline preload="metadata" [src]="api.mediaUrl(cl.path) + '#t=0.1'"></video>
                <i class="pl" aria-hidden="true">▶</i>
              }
            </button>
            <strong>{{ f.name }}</strong>
            <button type="button" class="vbtn" [class.on]="mine()[c.id] === f.id" [attr.aria-pressed]="mine()[c.id] === f.id" (click)="vote(c.id, f.id)">
              {{ mine()[c.id] === f.id ? '✓ Tu voto' : 'Votar' }}
            </button>
          </div>
        }
      </div>
      <p class="msg" [class.err]="msg().e" [class.ok]="!msg().e">{{ msg().t }}</p>
    }
  } @else { <p class="msg">Aún no hay finalistas.</p> }

  @if (viewer(); as vw) {
    <div class="viewer" #vroot role="dialog" aria-modal="true" [attr.aria-label]="vw.f.name">
      <button class="vclose" (click)="close()" aria-label="Cerrar">✕</button>
      <div class="vtitle">{{ vw.f.name }}</div>
      <div class="vstage">
        @if (items(vw.f).length > 1) {
          <button class="vnav l" (click)="step(-1)" aria-label="Anterior">‹</button>
          <button class="vnav r" (click)="step(1)" aria-label="Siguiente">›</button>
        }
        @for (m of shown(); track m.path) {
          @if (m.kind === 'video') {
            <video #vid autoplay playsinline [src]="api.mediaUrl(m.path)" (click)="toggle()"
                   (loadedmetadata)="dur.set($any($event.target).duration)" (timeupdate)="now.set($any($event.target).currentTime)"
                   (play)="playing.set(true)" (pause)="playing.set(false)"></video>
          } @else { <img class="vimg" [src]="api.mediaUrl(m.path)" [alt]="m.caption || vw.f.name"> }
        }
      </div>
      <div class="vbar">
        @if (shown()[0]?.kind === 'video') {
          <button (click)="seek(-10)" aria-label="Retroceder 10 segundos">⏪ 10</button>
          <button (click)="toggle()" [attr.aria-label]="playing() ? 'Pausa' : 'Reproducir'">{{ playing() ? '⏸' : '▶' }}</button>
          <button (click)="seek(10)" aria-label="Adelantar 10 segundos">10 ⏩</button>
          <span class="tm">{{ fmt(now()) }}</span>
          <input type="range" class="rng" min="0" [max]="dur() || 0" step="0.1" [value]="now()" (input)="setTime($any($event.target).value)" aria-label="Posición">
          <span class="tm">{{ fmt(dur() || 0) }}</span>
          <button (click)="mute()" aria-label="Silenciar">🔊</button>
        } @else { <span class="rng"></span> }
        <button class="btn" style="margin:0" (click)="voteFromViewer()">{{ mine()[cats()[idx()].id] === vw.f.id ? '✓ Tu voto' : 'Votar' }}</button>
      </div>
    </div>
  }`,
})
export class Vot2 implements OnInit, OnDestroy {
  api = inject(Api);
  fmt = fmt;
  fin = signal<Record<number, Fin[]>>({});
  mine = signal<Record<number, number>>({});
  media = signal<Record<string, MediaItem[]>>({});
  prog = signal({ done: 0, total: 0, open: false });
  msg = signal({ t: '', e: false });
  idx = signal(0);
  view = signal<'cat' | 'all'>('cat');
  viewer = signal<{ f: Fin; i: number } | null>(null);
  now = signal(0); dur = signal(0); playing = signal(false);
  vroot = viewChild<ElementRef<HTMLElement>>('vroot');
  vid = viewChild<ElementRef<HTMLVideoElement>>('vid');
  cats = computed(() => this.api.cats().filter(c => this.fin()[c.id]?.length));
  mineCount = computed(() => this.cats().filter(c => this.mine()[c.id]).length);
  shown = computed(() => { const v = this.viewer(); const m = v ? this.items(v.f)[v.i] : undefined; return m ? [m] : []; });

  items(f: Fin): MediaItem[] { return this.media()[`${f.category_id}|${key(f.name)}`] ?? []; }
  cover(f: Fin) { return this.items(f).find(m => m.kind === 'imagen'); }
  clip(f: Fin) { return this.items(f).find(m => m.kind === 'video'); }

  async ngOnInit() {
    const [f, v] = await Promise.all([this.api.rpc<Fin[]>('get_finalists'), this.api.rpc<{ category_id: number; finalist_id: number }[]>('my_votes')]);
    this.fin.set(group(f ?? [], 'category_id'));
    this.mine.set(Object.fromEntries((v ?? []).map(x => [x.category_id, x.finalist_id])));
    try {
      const rows = await this.api.rpc<MediaItem[]>('get_media', { p_result: 0 });
      const by: Record<string, MediaItem[]> = {};
      for (const r of rows ?? []) if (r.label) (by[`${r.category_id}|${key(r.label)}`] ||= []).push(r);
      this.media.set(by);
    } catch { /* sin media_votacion.sql las tarjetas muestran solo la inicial */ }
    await this.progress();
  }
  ngOnDestroy() { this.close(); }

  private async progress() {
    try {
      const p = await this.api.rpc<{ done: number; total: number; open: boolean }>('vote_progress');
      this.prog.set(p);
      if (p.open) { await this.api.refresh(); this.api.tab.set('resultado_2'); }
    } catch { /* ignorar */ }
  }
  async vote(cat: number, fin: number) {
    try {
      await this.api.rpc('cast_vote', { cat, fin });
      this.mine.update(m => ({ ...m, [cat]: fin }));
      this.msg.set({ t: 'Voto guardado', e: false });
      await this.progress();
    } catch (e) { this.msg.set({ t: (e as Error).message, e: true }); }
  }

  // Vista previa al pasar el ratón
  hover(ev: Event, on: boolean) {
    const v = (ev.currentTarget as HTMLElement).querySelector('video');
    if (!v) return;
    if (on) v.play().catch(() => {}); else { v.pause(); v.currentTime = 0.1; }
  }

  // Pantalla completa
  open(f: Fin) {
    const its = this.items(f); if (!its.length) return;
    const vi = its.findIndex(m => m.kind === 'video');
    this.now.set(0); this.dur.set(0); this.playing.set(false);
    this.viewer.set({ f, i: vi >= 0 ? vi : 0 });
    document.body.style.overflow = 'hidden';
    setTimeout(() => { const el = this.vroot()?.nativeElement; if (el?.requestFullscreen) el.requestFullscreen().catch(() => {}); });
  }
  close() {
    if (this.viewer()) this.viewer.set(null);
    document.body.style.overflow = '';
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  step(d: number) {
    const v = this.viewer(); if (!v) return;
    const n = this.items(v.f).length;
    this.now.set(0); this.dur.set(0);
    this.viewer.set({ f: v.f, i: (v.i + d + n) % n });
  }
  toggle() { const v = this.vid()?.nativeElement; if (!v) return; if (v.paused) v.play().catch(() => {}); else v.pause(); }
  seek(d: number) { const v = this.vid()?.nativeElement; if (v) v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + d)); }
  setTime(t: string) { const v = this.vid()?.nativeElement; if (v) v.currentTime = Number(t); }
  mute() { const v = this.vid()?.nativeElement; if (v) v.muted = !v.muted; }
  async voteFromViewer() { const v = this.viewer(); if (!v) return; await this.vote(this.cats()[this.idx()].id, v.f.id); this.close(); }

  @HostListener('document:fullscreenchange') onFs() { if (this.viewer() && !document.fullscreenElement) this.close(); }
  @HostListener('document:keydown', ['$event']) onKey(e: KeyboardEvent) {
    if (!this.viewer()) return;
    if (e.key === 'Escape') this.close();
    else if (e.key === 'ArrowLeft') this.seek(-10);
    else if (e.key === 'ArrowRight') this.seek(10);
    else if (e.key === ' ') { e.preventDefault(); this.toggle(); }
  }
}
