import { AfterViewInit, Component, ElementRef, HostListener, OnDestroy, OnInit, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { Api, MediaItem } from './api';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

@Component({
  selector: 'app-viewer',
  template: `
  <div class="viewer" #root role="dialog" aria-modal="true" [attr.aria-label]="title()">
    <button class="vclose btn btn-dark border" (click)="close()" aria-label="Cerrar">✕</button>
    <div class="vtitle">{{ title() }}</div>
    <div class="vstage">
      @if (items().length > 1) {
        <button class="vnav l btn btn-dark" (click)="step(-1)" aria-label="Anterior">‹</button>
        <button class="vnav r btn btn-dark" (click)="step(1)" aria-label="Siguiente">›</button>
      }
      @for (m of cur(); track m.path) {
        @if (m.kind === 'video') {
          <video #vid autoplay playsinline [src]="api.mediaUrl(m.path)" (click)="toggle()"
                 (loadedmetadata)="dur.set($any($event.target).duration)" (timeupdate)="now.set($any($event.target).currentTime)"
                 (play)="playing.set(true)" (pause)="playing.set(false)" (volumechange)="muted.set($any($event.target).muted)"></video>
        } @else if (m.kind === 'audio') {
          <div class="text-center text-body-secondary" (click)="toggle()">
            <div class="display-1" aria-hidden="true">🎵</div>
            <audio #vid autoplay [src]="api.mediaUrl(m.path)"
                   (loadedmetadata)="dur.set($any($event.target).duration)" (timeupdate)="now.set($any($event.target).currentTime)"
                   (play)="playing.set(true)" (pause)="playing.set(false)" (volumechange)="muted.set($any($event.target).muted)"></audio>
          </div>
        } @else { <img class="vimg" [src]="api.mediaUrl(m.path)" [alt]="m.caption || title()"> }
      }
    </div>
    <div class="vbar d-flex align-items-center gap-2 p-3">
      @if (isMedia()) {
        <button class="btn btn-sm btn-outline-light" (click)="seek(-10)" aria-label="Retroceder 10 segundos">⏪ 10</button>
        <button class="btn btn-sm btn-outline-light" (click)="toggle()" [attr.aria-label]="playing() ? 'Pausa' : 'Reproducir'">{{ playing() ? '⏸' : '▶' }}</button>
        <button class="btn btn-sm btn-outline-light" (click)="seek(10)" aria-label="Adelantar 10 segundos">10 ⏩</button>
        <span class="tm">{{ fmt(now()) }}</span>
        <input type="range" class="rng" min="0" [max]="dur() || 0" step="0.1" [value]="now()" (input)="setTime($any($event.target).value)" aria-label="Posición">
        <span class="tm">{{ fmt(dur() || 0) }}</span>
        <button class="btn btn-sm btn-outline-light" (click)="mute()" [attr.aria-label]="muted() ? 'Activar sonido' : 'Silenciar'">{{ muted() ? '🔇' : '🔊' }}</button>
      } @else { <span class="rng"></span> }
      @if (voteLabel(); as vl) { <button class="btn btn-primary" (click)="vote.emit()">{{ vl }}</button> }
    </div>
  </div>`,
})
export class Viewer implements OnInit, AfterViewInit, OnDestroy {
  api = inject(Api);
  fmt = fmt;
  title = input.required<string>();
  items = input.required<MediaItem[]>();
  voteLabel = input<string | null>(null);
  closed = output<void>();
  vote = output<void>();
  i = signal(0); now = signal(0); dur = signal(0); playing = signal(false); muted = signal(false);
  root = viewChild.required<ElementRef<HTMLElement>>('root');
  vid = viewChild<ElementRef<HTMLMediaElement>>('vid');
  cur = computed(() => { const m = this.items()[this.i()]; return m ? [m] : []; });

  isMedia = computed(() => { const k = this.cur()[0]?.kind; return k === 'video' || k === 'audio'; });

  ngOnInit() { const vi = this.items().findIndex(m => m.kind === 'video' || m.kind === 'audio'); this.i.set(vi >= 0 ? vi : 0); }
  ngAfterViewInit() {
    document.body.style.overflow = 'hidden';
    const el = this.root().nativeElement;
    if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
  }
  ngOnDestroy() { this.cleanup(); }
  private cleanup() { document.body.style.overflow = ''; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  close() { this.cleanup(); this.closed.emit(); }
  step(d: number) { const n = this.items().length; this.now.set(0); this.dur.set(0); this.i.set((this.i() + d + n) % n); }
  toggle() { const v = this.vid()?.nativeElement; if (!v) return; if (v.paused) v.play().catch(() => {}); else v.pause(); }
  seek(d: number) { const v = this.vid()?.nativeElement; if (v) v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + d)); }
  setTime(t: string) { const v = this.vid()?.nativeElement; if (v) v.currentTime = Number(t); }
  mute() { const v = this.vid()?.nativeElement; if (v) v.muted = !v.muted; }

  @HostListener('document:fullscreenchange') onFs() { if (!document.fullscreenElement) this.close(); }
  @HostListener('document:keydown', ['$event']) onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') this.close();
    else if (e.key === 'ArrowLeft') this.seek(-10);
    else if (e.key === 'ArrowRight') this.seek(10);
    else if (e.key === ' ') { e.preventDefault(); this.toggle(); }
  }
}