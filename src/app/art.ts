import { Component, computed, inject, input, output } from '@angular/core';
import { Api } from './api';

export interface Item { kind: string; path: string; }

// Vista previa al pasar el ratón: con sonido (si el navegador lo bloquea, en silencio)
export function hoverPreview(ev: Event, on: boolean) {
  const el = ev.currentTarget as HTMLElement;
  const v = el instanceof HTMLMediaElement ? el : el.querySelector<HTMLMediaElement>('video, audio');
  if (!v) return;
  if (on) { v.muted = false; v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }); }
  else { v.pause(); v.currentTime = 0.1; }
}

@Component({
  selector: 'app-art',
  template: `
  <button type="button" class="art" [class.nocv]="!cover()" [class.empty]="!items().length"
          (mouseenter)="hover($event, true)" (mouseleave)="hover($event, false)" (focus)="hover($event, true)" (blur)="hover($event, false)"
          (click)="items().length && open.emit()" [attr.aria-label]="items().length ? 'Ver contenido de ' + name() : name()">
    @if (cover(); as img) { <img class="cv" [src]="api.mediaUrl(img.path)" alt=""> }
    @else if (!clip()) { <span class="ini">{{ track() ? '🎵' : name().charAt(0) }}</span> }
    @if (clip(); as cl) {
      <video class="pv" loop playsinline preload="metadata" [src]="api.mediaUrl(cl.path) + '#t=0.1'"></video>
      <i class="pl" aria-hidden="true">🔊</i>
    } @else if (track(); as au) {
      <audio loop preload="none" [src]="api.mediaUrl(au.path)"></audio>
      <i class="pl" aria-hidden="true">🎵</i>
    }
    <ng-content />
  </button>`,
})
export class Art {
  api = inject(Api);
  name = input.required<string>();
  items = input<Item[]>([]);
  open = output<void>();
  cover = computed(() => this.items().find(m => m.kind === 'imagen'));
  clip = computed(() => this.items().find(m => m.kind === 'video'));
  track = computed(() => this.items().find(m => m.kind === 'audio'));
  hover = hoverPreview;
}