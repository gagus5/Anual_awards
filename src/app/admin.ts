import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, LABELS, group } from './api';

interface Prog { done: number; total: number; manual: boolean; all: boolean; open: boolean; }

@Component({
  selector: 'app-admin', imports: [FormsModule],
  template: `
  <div class="card mb-3"><div class="card-body">
    <h2>Secciones visibles</h2><p class="text-body-secondary">Activa o desactiva cada apartado.</p>
    @for (k of keys; track k) {
      <div class="form-check form-switch fs-5 mb-2">
        <input class="form-check-input" type="checkbox" role="switch" [id]="'sw' + k" [checked]="isOn(k)" (change)="toggle(k, $event)">
        <label class="form-check-label" [for]="'sw' + k">{{ k === 'resultado_2' ? 'Ganadores (forzar publicación)' : labels[k] }}</label>
      </div>
    }
    @if (perr()) { <div class="text-danger small">{{ perr() }}</div> }
    @if (prog(); as p) {
      <div class="alert mt-3 mb-0 py-2" [class.alert-warning]="p.manual" [class.alert-success]="!p.manual && p.all" [class.alert-secondary]="!p.manual && !p.all" role="status">
        Han votado en todas las categorías <b>{{ p.done }}/{{ p.total }}</b> personas.
        @if (p.manual) { El interruptor «Ganadores» está <b>activado</b>: los ganadores se ven aunque falte gente. Desactívalo para que esperen a que voten todos. }
        @else if (p.all) { Han votado todos: los ganadores se publican solos. }
        @else { Los ganadores se publicarán solos cuando voten todos. }
      </div>
    }
  </div></div>
  @for (c of api.cats(); track c.id) {
    <div class="card mb-3"><div class="card-body">
      <h2>{{ c.name }}</h2>
      <p class="text-body-secondary small">{{ summary(c.id) }}</p>
      <datalist [id]="'dl' + c.id">@for (x of cand()[c.id] ?? []; track x.nominee) { <option [value]="x.nominee">{{ x.n }} nominaciones</option> }</datalist>
      @for (name of v[c.id]; track $index; let i = $index) {
        <div class="input-group mb-2">
          <input type="text" class="form-control" maxlength="80" [attr.list]="'dl' + c.id" [placeholder]="'Finalista ' + (i + 1)" [attr.aria-label]="'Finalista ' + (i + 1)"
                 [ngModel]="name" (ngModelChange)="v[c.id][i] = $event">
          <button type="button" class="btn btn-outline-danger" (click)="remove(c.id, i)" [attr.aria-label]="'Quitar finalista ' + (i + 1)">✕</button>
        </div>
      }
      <div class="d-flex flex-wrap gap-2 mt-1">
        <button type="button" class="btn btn-outline-primary" (click)="add(c.id)">＋ Añadir finalista</button>
        <button type="button" class="btn btn-primary" (click)="save(c.id)">Guardar finalistas</button>
      </div>
      @if (msg()[c.id]; as m) { <div class="form-text mt-2" [class.text-danger]="m.e" [class.text-primary]="!m.e">{{ m.t }}</div> }
      <hr class="my-3">
      <div class="small text-body-secondary mb-2">Ganador fijado: esta categoría no se vota y sale directamente en Ganadores.</div>
      @if (winnerName(c.id); as wn) {
        <div class="alert alert-success py-2 mb-0 d-flex flex-wrap justify-content-between align-items-center gap-2">
          <span>🏆 <b>{{ wn }}</b></span>
          <button type="button" class="btn btn-sm btn-outline-danger" (click)="setWinner(c.id, '')">Quitar ganador</button>
        </div>
      } @else if (fin()[c.id]?.length) {
        <div class="input-group">
          <select class="form-select" #sel [attr.aria-label]="'Ganador de ' + c.name">
            <option value="">— Elige un finalista —</option>
            @for (f of fin()[c.id]; track f.id) { <option [value]="f.id">{{ f.name }}</option> }
          </select>
          <button type="button" class="btn btn-warning" [disabled]="!sel.value" (click)="setWinner(c.id, sel.value)">🏆 Fijar ganador</button>
        </div>
      } @else { <div class="form-text">Guarda primero los finalistas para poder fijar uno como ganador.</div> }
      <hr class="my-3">
      <div class="small text-body-secondary mb-2">Canción de la revelación: suena al revelar el ganador (enlace de YouTube o Spotify, o un MP3).</div>
      @if (songs()[c.id]; as sg) {
        <div class="alert alert-info py-2 d-flex flex-wrap justify-content-between align-items-center gap-2">
          <span>🎵 {{ songLabel(sg) }}</span>
          <button type="button" class="btn btn-sm btn-outline-danger" (click)="clearSong(c.id)">Quitar canción</button>
        </div>
      }
      <div class="input-group mb-2">
        <input type="url" class="form-control" #lnk placeholder="Enlace de YouTube o Spotify" [attr.aria-label]="'Enlace de la canción de ' + c.name" (keydown.enter)="saveLink(c.id, lnk)">
        <button type="button" class="btn btn-outline-primary" (click)="saveLink(c.id, lnk)">Guardar enlace</button>
      </div>
      <label class="upl" [class.busy]="songBusy()[c.id]">
        <input type="file" class="sr" accept="audio/mpeg,.mp3" [disabled]="!!songBusy()[c.id]" (change)="uploadSong(c.id, $event)">
        {{ songBusy()[c.id] || '＋ Subir un MP3' }}
      </label>
      @if (songMsg()[c.id]; as sm) { <div class="form-text mt-1" [class.text-danger]="sm.e" [class.text-primary]="!sm.e">{{ sm.t }}</div> }
    </div></div>
  }`,
})
export class Admin implements OnInit {
  api = inject(Api);
  labels = LABELS;
  keys = ['votacion_1', 'resultado_1', 'votacion_2', 'resultado_2'];
  cand = signal<Record<number, { nominee: string; n: number }[]>>({});
  prog = signal<Prog | null>(null);
  fin = signal<Record<number, { id: number; name: string }[]>>({});
  win = signal<Record<number, number>>({});
  songs = signal<Record<number, { provider: string; ref: string }>>({});
  songBusy = signal<Record<number, string>>({});
  songMsg = signal<Record<number, { t: string; e: boolean }>>({});
  v: Record<number, string[]> = {};
  msg = signal<Record<number, { t: string; e: boolean }>>({});
  perr = signal('');
  constructor() { for (const c of this.api.cats()) this.v[c.id] = ['', '', '', '']; }
  async ngOnInit() {
    const [cd, fi] = await Promise.all([this.api.rpc<any[]>('admin_candidates'), this.api.rpc<any[]>('get_finalists')]);
    this.cand.set(group(cd ?? [], 'category_id'));
    const byCat = group(fi ?? [], 'category_id');
    for (const c of this.api.cats()) if (byCat[c.id]?.length) this.v[c.id] = byCat[c.id].map(f => f.name);
    await Promise.all([this.loadFin(), this.loadProg(), this.loadSongs()]);
  }
  // Finalistas ya guardados (con id) y ganadores fijados
  private async loadFin() {
    const [fi, w] = await Promise.all([this.api.rpc<any[]>('get_finalists'), this.api.rpc<{ category_id: number; finalist_id: number }[]>('admin_winners').catch(() => [])]);
    this.fin.set(group(fi ?? [], 'category_id'));
    this.win.set(Object.fromEntries((w ?? []).map(x => [x.category_id, x.finalist_id])));
  }
  private async loadSongs() {
    try { const r = await this.api.rpc<{ category_id: number; provider: string; ref: string }[]>('admin_songs'); this.songs.set(Object.fromEntries((r ?? []).map(x => [x.category_id, x]))); }
    catch { this.songs.set({}); }
  }
  songLabel(s: { provider: string; ref: string }) {
    return s.provider === 'youtube' ? `YouTube (${s.ref})` : s.provider === 'spotify' ? `Spotify (${s.ref.split('/')[0]})` : 'MP3 subido';
  }
  private sayS(cat: number, t: string, e: boolean) { this.songMsg.update(m => ({ ...m, [cat]: { t, e } })); }
  async saveLink(cat: number, el: HTMLInputElement) {
    const url = el.value.trim(); if (!url) return this.sayS(cat, 'Pega un enlace de YouTube o Spotify.', true);
    try { await this.api.rpc('admin_set_song_link', { p_cat: cat, p_url: url }); el.value = ''; await this.loadSongs(); this.sayS(cat, 'Canción guardada', false); }
    catch (e) { this.sayS(cat, (e as Error).message, true); }
  }
  async clearSong(cat: number) {
    try { await this.api.rpc('admin_clear_song', { p_cat: cat }); await this.loadSongs(); this.sayS(cat, 'Canción quitada', false); }
    catch (e) { this.sayS(cat, (e as Error).message, true); }
  }
  async uploadSong(cat: number, ev: Event) {
    const el = ev.target as HTMLInputElement; const file = el.files?.[0]; el.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.mp3') && file.type !== 'audio/mpeg') return this.sayS(cat, 'Solo se admiten archivos MP3.', true);
    if (file.size > 50 * 1024 * 1024) return this.sayS(cat, 'El MP3 supera los 50 MB.', true);
    this.songBusy.update(b => ({ ...b, [cat]: `Subiendo ${file.name}…` }));
    try {
      const path = await this.api.rpc<string>('admin_request_song_upload', { p_cat: cat });
      await this.api.upload(path, file.type === 'audio/mpeg' ? file : new File([file], file.name, { type: 'audio/mpeg' }));
      await this.api.rpc('admin_finish_upload', { p_path: path });
      await this.loadSongs(); this.sayS(cat, 'MP3 guardado', false);
    } catch (e) { this.sayS(cat, (e as Error).message, true); }
    this.songBusy.update(b => { const n = { ...b }; delete n[cat]; return n; });
  }
  winnerName(cat: number) { const id = this.win()[cat]; return id ? this.fin()[cat]?.find(f => f.id === id)?.name ?? null : null; }
  async setWinner(cat: number, id: string) {
    try {
      await this.api.rpc('admin_set_winner', { p_cat: cat, p_finalist: id ? Number(id) : null });
      await Promise.all([this.loadFin(), this.loadProg()]);
      this.msg.update(m => ({ ...m, [cat]: { t: id ? 'Ganador fijado' : 'Ganador quitado: vuelve a votarse', e: false } }));
    } catch (e) { this.msg.update(m => ({ ...m, [cat]: { t: (e as Error).message, e: true } })); }
  }
  private async loadProg() { try { this.prog.set(await this.api.rpc<Prog>('vote_progress')); } catch { this.prog.set(null); } }
  // «Ganadores» muestra el interruptor manual real, no el estado mezclado con el recuento automático
  isOn(k: string) { return k === 'resultado_2' && this.prog() ? this.prog()!.manual : !!this.api.pages()[k]; }
  summary(id: number) { return (this.cand()[id] ?? []).slice(0, 8).map(x => `${x.nominee} (${x.n})`).join(' · ') || 'Sin nominaciones aún'; }
  async toggle(k: string, ev: Event) {
    const el = ev.target as HTMLInputElement;
    try {
      this.perr.set(''); await this.api.setPage(k, el.checked);
      await this.api.refresh(); await this.loadProg();
    } catch (e) { el.checked = !el.checked; this.perr.set((e as Error).message); }
  }
  add(cat: number) { this.v[cat].push(''); }
  remove(cat: number, i: number) { this.v[cat].splice(i, 1); }
  async save(cat: number) {
    const names = this.v[cat].map(s => s.trim()).filter(Boolean);
    try {
      await this.api.rpc('admin_set_finalists', { cat, names });
      this.v[cat] = names.length ? names : [''];
      this.msg.update(m => ({ ...m, [cat]: { t: `Guardado: ${names.length} finalistas`, e: false } })); await Promise.all([this.loadFin(), this.loadProg()]);
    }
    catch (e) { this.msg.update(m => ({ ...m, [cat]: { t: (e as Error).message, e: true } })); }
  }
}