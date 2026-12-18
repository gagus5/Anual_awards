import { Component, inject, input } from '@angular/core';
import { Api, MediaItem } from './api';

@Component({
  selector: 'app-media',
  template: `
  @if (items().length) {
    <div class="media">
      @for (m of items(); track m.path) {
        <figure>
          @if (m.kind === 'video') { <video controls preload="metadata" playsinline [src]="api.mediaUrl(m.path)"></video> }
          @else { <img loading="lazy" [src]="api.mediaUrl(m.path)" [alt]="m.caption || m.label || 'Captura'"> }
          @if (m.label || m.caption) { <figcaption>@if (m.label) { <b>{{ m.label }}</b> } {{ m.caption }}</figcaption> }
        </figure>
      }
    </div>
  }`,
})
export class Media { api = inject(Api); items = input.required<MediaItem[]>(); }
