import { Component, inject, input } from '@angular/core';
import { Api, MediaItem } from './api';

@Component({
  selector: 'app-media',
  template: `
  @if (items().length) {
    <div class="media row row-cols-1 row-cols-md-2 g-3 mt-1">
      @for (m of items(); track m.path) {
        <figure class="col">
          @if (m.kind === 'video') { <video controls preload="metadata" playsinline [src]="api.mediaUrl(m.path)"></video> }
          @else if (m.kind === 'audio') { <audio class="w-100" controls preload="metadata" [src]="api.mediaUrl(m.path)"></audio> }
          @else { <img loading="lazy" [src]="api.mediaUrl(m.path)" [alt]="m.caption || m.label || 'Captura'"> }
          @if (m.label || m.caption) { <figcaption>@if (m.label) { <b>{{ m.label }}</b> } {{ m.caption }}</figcaption> }
        </figure>
      }
    </div>
  }`,
})
export class Media { api = inject(Api); items = input.required<MediaItem[]>(); }