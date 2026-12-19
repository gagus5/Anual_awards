import { Injectable, computed, signal } from '@angular/core';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';

export interface Cat { id: number; name: string; description: string | null; }
export interface MediaItem { category_id: number; label: string | null; caption: string | null; kind: string; path: string; }
export const mkey = (cat: number, name: string) => `${cat}|${name.trim().toLowerCase()}`;
export function mediaBy<T extends { category_id: number; label: string | null }>(rows: T[]) {
  const by: Record<string, T[]> = {};
  for (const r of rows) if (r.label) (by[mkey(r.category_id, r.label)] ||= []).push(r);
  return by;
}
export const LABELS: Record<string, string> = { votacion_1: 'Nominaciones', resultado_1: 'Nominados', votacion_2: 'Votación final', resultado_2: 'Ganadores', admin: 'Admin', medios: 'Medios' };
export const group = <T extends Record<string, any>>(rows: T[], key: keyof T) =>
  rows.reduce((o, r) => ((o[r[key]] ||= []).push(r), o), {} as Record<number, T[]>);

@Injectable({ providedIn: 'root' })
export class Api {
  private sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  private code = '';
  me = signal<{ name: string; role: string } | null>(null);
  pages = signal<Record<string, boolean>>({});
  cats = signal<Cat[]>([]);
  tab = signal('');
  tabs = computed(() => {
    const t = ['votacion_1', 'resultado_1', 'votacion_2', 'resultado_2'].filter(k => this.pages()[k]);
    return this.me()?.role === 'admin' ? [...t, 'admin', 'medios'] : t;
  });
  current = computed(() => (this.tabs().includes(this.tab()) ? this.tab() : this.tabs()[0] ?? ''));

  async rpc<T = any>(fn: string, args: object = {}): Promise<T> {
    const { data, error } = await this.sb.rpc(fn, { p_code: this.code, ...args });
    if (error) throw new Error(error.message);
    return data as T;
  }
  mediaUrl(path: string) { return `${SUPABASE_URL}/storage/v1/object/public/resultados/${encodeURIComponent(path)}`; }
  saved(): string | null { try { return localStorage.getItem('ca_code'); } catch { return null; } }
  async login(code: string) {
    this.code = code;
    try {
      const d = await this.rpc('bootstrap');
      try { localStorage.setItem('ca_code', code); } catch { /* sin almacenamiento */ }
      this.pages.set(d.pages ?? {}); this.cats.set(d.cats); this.me.set({ name: d.name, role: d.role });
    } catch (e) { this.code = ''; throw e; }
  }
  logout() { this.code = ''; try { localStorage.removeItem('ca_code'); } catch { /* */ } this.me.set(null); this.tab.set(''); }
  async refresh() {
    if (!this.code) return;
    try { const d = await this.rpc('bootstrap'); this.pages.set(d.pages ?? {}); this.cats.set(d.cats); } catch { /* se reintenta en el siguiente ciclo */ }
  }
  async upload(path: string, file: File) {
    const { error } = await this.sb.storage.from('resultados').upload(path, file, { contentType: file.type, upsert: false, cacheControl: '31536000' });
    if (error) throw new Error(error.message);
  }
  async setPage(name: string, on: boolean) {
    await this.rpc('admin_set_page', { p_name: name, p_on: on });
    this.pages.update(p => ({ ...p, [name]: on }));
  }
}
