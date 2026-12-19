import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Api, MediaItem, group, mediaBy, mkey } from './api';
import { Art, hoverPreview } from './art';
import { Viewer } from './viewer';

interface Fin { id: number; category_id: number; name: string; }
interface Row extends MediaItem { id: number; }
const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3' };

@Component({
  selector: 'app-medios', imports: [Art, Viewer],
  template: `
  <div class="card mb-3"><div class="card-body">
    <h2>Medios de los finalistas</h2>
    <p class="text-body-secondary">Arrastra un archivo sobre la tarjeta o usa el botón. Imágenes PNG, JPG, WebP o GIF; vídeos MP4 o WebM; audio MP3; máximo 50 MB cada uno.
      La primera imagen es la portada y el primer vídeo es la vista previa (con sonido al pasar el ratón).</p>
    <div class="btn-group" role="group">
      <button class="btn" [class.btn-primary]="target() === 0" [class.btn-outline-primary]="target() !== 0" (click)="setTarget(0)">Tarjetas de votación</button>
      <button class="btn" [class.btn-primary]="target() === 2" [class.btn-outline-primary]="target() !== 2" (click)="setTarget(2)">Resultado final</button>
    </div>
  </div></div>
  @for (c of cats(); track c.id) {
    <h2 class="hero small">{{ c.name }}</h2>
    <div class="row row-cols-2 row-cols-md-4 g-3">
      @for (f of fin()[c.id]; track f.id) {
        <div class="col">
          <div class="fcard" [class.drop]="over() === f.id" (dragover)="$event.preventDefault(); over.set(f.id)" (dragleave)="over.set(0)" (drop)="drop($event, f)">
            <app-art [name]="f.name" [items]="items(f)" (open)="viewer.set(f)" />
            <strong>{{ f.name }}</strong>
            @if (items(f).length) {
              <div class="d-flex flex-wrap gap-1 mt-2">
                @for (m of items(f); track m.id) {
                  <div class="th">
                    @if (m.kind === 'video') { <video playsinline preload="metadata" [src]="api.mediaUrl(m.path) + '#t=0.1'" (mouseenter)="hover($event, true)" (mouseleave)="hover($event, false)"></video> }
                    @else if (m.kind === 'audio') {
                      <div class="d-flex align-items-center justify-content-center h-100 fs-4" (mouseenter)="hover($event, true)" (mouseleave)="hover($event, false)">
                        🎵<audio preload="none" [src]="api.mediaUrl(m.path)"></audio>
                      </div>
                    }
                    @else { <img loading="lazy" [src]="api.mediaUrl(m.path)" alt=""> }
                    <button type="button" class="x" (click)="remove(m)" aria-label="Quitar archivo">✕</button>
                  </div>
                }
              </div>
            }
            <label class="upl mt-2" [class.busy]="busy()[f.id]">
              <input type="file" class="sr" multiple accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,audio/mpeg,.mp3" [disabled]="!!busy()[f.id]" (change)="pick($event, f)">
              {{ busy()[f.id] || '＋ Subir imagen, vídeo o MP3' }}
            </label>
            @if (msg()[f.id]; as m) { <div class="form-text mt-1" [class.text-danger]="m.e" [class.text-primary]="!m.e">{{ m.t }}</div> }
          </div>
        </div>
      }
    </div>
  } @empty { <p class="text-body-secondary">Primero elige los finalistas en la pestaña Admin.</p> }

  @if (viewer(); as vw) { <app-viewer [title]="vw.name" [items]="items(vw)" (closed)="viewer.set(null)" /> }`,
})
export class Medios implements OnInit {
  api = inject(Api);
  hover = hoverPreview;
  target = signal<0 | 2>(0);
  fin = signal<Record<number, Fin[]>>({});
  media = signal<Record<string, Row[]>>({});
  busy = signal<Record<number, string>>({});
  msg = signal<Record<number, { t: string; e: boolean }>>({});
  over = signal(0);
  viewer = signal<Fin | null>(null);
  cats = computed(() => this.api.cats().filter(c => this.fin()[c.id]?.length));
  items(f: Fin): Row[] { return this.media()[mkey(f.category_id, f.name)] ?? []; }

  async ngOnInit() {
    this.fin.set(group(await this.api.rpc<Fin[]>('get_finalists') ?? [], 'category_id'));
    await this.load();
  }
  async load() {
    try { this.media.set(mediaBy(await this.api.rpc<Row[]>('admin_media', { p_target: this.target() }) ?? [])); } catch { this.media.set({}); }
  }
  setTarget(t: 0 | 2) { this.target.set(t); this.load(); }
  pick(ev: Event, f: Fin) { const el = ev.target as HTMLInputElement; const files = Array.from(el.files ?? []); el.value = ''; this.upload(files, f); }
  drop(ev: DragEvent, f: Fin) { ev.preventDefault(); this.over.set(0); this.upload(Array.from(ev.dataTransfer?.files ?? []), f); }
  private say(f: Fin, t: string, e: boolean) { this.msg.update(m => ({ ...m, [f.id]: { t, e } })); }

  async upload(files: File[], f: Fin) {
    let ok = 0;
    for (const file of files) {
      const ext = EXT[file.type] ?? (file.name.toLowerCase().endsWith('.mp3') ? 'mp3' : undefined);
      if (!ext) { this.say(f, `Formato no permitido: ${file.name}`, true); continue; }
      if (file.size > 50 * 1024 * 1024) { this.say(f, `${file.name} supera los 50 MB`, true); continue; }
      this.busy.update(b => ({ ...b, [f.id]: `Subiendo ${file.name}…` }));
      try {
        const path = await this.api.rpc<string>('admin_request_upload', { p_target: this.target(), p_cat: f.category_id, p_label: f.name, p_ext: ext });
        await this.api.upload(path, ext === 'mp3' && file.type !== 'audio/mpeg' ? new File([file], file.name, { type: 'audio/mpeg' }) : file);
        await this.api.rpc('admin_finish_upload', { p_path: path });
        ok++; this.say(f, ok > 1 ? `${ok} archivos subidos ✓` : 'Subido ✓', false);
      } catch (e) { this.say(f, (e as Error).message, true); }
    }
    this.busy.update(b => { const n = { ...b }; delete n[f.id]; return n; });
    await this.load();
  }
  async remove(m: Row) {
    if (!confirm('¿Quitar este archivo de la web?')) return;
    try { await this.api.rpc('admin_delete_media', { p_target: this.target(), p_id: m.id }); await this.load(); } catch { /* se mantiene */ }
  }
}