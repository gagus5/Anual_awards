import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Api, group } from './api';

interface Fin { id: number; category_id: number; name: string; }
interface Row { id: number; category_id: number; label: string; kind: string; path: string; }
const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm' };
const key = (s: string) => s.trim().toLowerCase();

@Component({
  selector: 'app-medios',
  template: `
  <div class="card">
    <h2>Medios de los finalistas</h2>
    <p class="d">Arrastra un archivo sobre la tarjeta o usa el botón. Imágenes PNG, JPG, WebP o GIF; vídeos MP4 o WebM; máximo 50 MB cada uno.
      La primera imagen es la portada y el primer vídeo es la vista previa.</p>
    <div class="seg">
      <button [class.on]="target() === 0" (click)="setTarget(0)">Tarjetas de votación</button>
      <button [class.on]="target() === 2" (click)="setTarget(2)">Resultado final</button>
    </div>
  </div>
  @for (c of cats(); track c.id) {
    <h2 class="hero small">{{ c.name }}</h2>
    <div class="cards">
      @for (f of fin()[c.id]; track f.id) {
        <div class="fcard" [class.drop]="over() === f.id"
             (dragover)="$event.preventDefault(); over.set(f.id)" (dragleave)="over.set(0)" (drop)="drop($event, f)">
          <div class="art" [class.nocv]="!cover(f)" (mouseenter)="hover($event, true)" (mouseleave)="hover($event, false)">
            @if (cover(f); as img) { <img class="cv" [src]="api.mediaUrl(img.path)" alt=""> }
            @else if (!clip(f)) { <span class="ini">{{ f.name.charAt(0) }}</span> }
            @if (clip(f); as cl) { <video class="pv" muted loop playsinline preload="metadata" [src]="api.mediaUrl(cl.path) + '#t=0.1'"></video> }
          </div>
          <strong>{{ f.name }}</strong>
          @if (items(f).length) {
            <div class="thumbs">
              @for (m of items(f); track m.id) {
                <div class="th">
                  @if (m.kind === 'video') {
                    <video muted playsinline preload="metadata" [src]="api.mediaUrl(m.path) + '#t=0.1'" (mouseenter)="hover($event, true)" (mouseleave)="hover($event, false)"></video>
                  } @else { <img loading="lazy" [src]="api.mediaUrl(m.path)" alt=""> }
                  <button type="button" class="x" (click)="remove(m)" aria-label="Quitar archivo">✕</button>
                </div>
              }
            </div>
          }
          <label class="upl" [class.busy]="busy()[f.id]">
            <input type="file" class="sr" multiple accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm" [disabled]="!!busy()[f.id]" (change)="pick($event, f)">
            {{ busy()[f.id] || '＋ Subir imagen o vídeo' }}
          </label>
          <p class="msg" [class.err]="msg()[f.id]?.e" [class.ok]="msg()[f.id] && !msg()[f.id].e">{{ msg()[f.id]?.t }}</p>
        </div>
      }
    </div>
  } @empty { <p class="msg">Primero elige los finalistas en la pestaña Admin.</p> }`,
})
export class Medios implements OnInit {
  api = inject(Api);
  target = signal<0 | 2>(0);
  fin = signal<Record<number, Fin[]>>({});
  media = signal<Record<string, Row[]>>({});
  busy = signal<Record<number, string>>({});
  msg = signal<Record<number, { t: string; e: boolean }>>({});
  over = signal(0);
  cats = computed(() => this.api.cats().filter(c => this.fin()[c.id]?.length));

  items(f: Fin): Row[] { return this.media()[`${f.category_id}|${key(f.name)}`] ?? []; }
  cover(f: Fin) { return this.items(f).find(m => m.kind === 'imagen'); }
  clip(f: Fin) { return this.items(f).find(m => m.kind === 'video'); }

  async ngOnInit() {
    const f = await this.api.rpc<Fin[]>('get_finalists');
    this.fin.set(group(f ?? [], 'category_id'));
    await this.load();
  }
  async load() {
    try {
      const rows = await this.api.rpc<Row[]>('admin_media', { p_target: this.target() });
      const by: Record<string, Row[]> = {};
      for (const r of rows ?? []) (by[`${r.category_id}|${key(r.label)}`] ||= []).push(r);
      this.media.set(by);
    } catch { this.media.set({}); }
  }
  setTarget(t: 0 | 2) { this.target.set(t); this.load(); }

  hover(ev: Event, on: boolean) {
    const el = ev.currentTarget as HTMLElement;
    const v = el instanceof HTMLVideoElement ? el : el.querySelector('video');
    if (!v) return;
    if (on) v.play().catch(() => {}); else { v.pause(); v.currentTime = 0.1; }
  }
  pick(ev: Event, f: Fin) { const el = ev.target as HTMLInputElement; const files = Array.from(el.files ?? []); el.value = ''; this.upload(files, f); }
  drop(ev: DragEvent, f: Fin) { ev.preventDefault(); this.over.set(0); this.upload(Array.from(ev.dataTransfer?.files ?? []), f); }

  private say(f: Fin, t: string, e: boolean) { this.msg.update(m => ({ ...m, [f.id]: { t, e } })); }
  async upload(files: File[], f: Fin) {
    let ok = 0;
    for (const file of files) {
      const ext = EXT[file.type];
      if (!ext) { this.say(f, `Formato no permitido: ${file.name}`, true); continue; }
      if (file.size > 50 * 1024 * 1024) { this.say(f, `${file.name} supera los 50 MB`, true); continue; }
      this.busy.update(b => ({ ...b, [f.id]: `Subiendo ${file.name}…` }));
      try {
        const path = await this.api.rpc<string>('admin_request_upload', { p_target: this.target(), p_cat: f.category_id, p_label: f.name, p_ext: ext });
        await this.api.upload(path, file);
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
