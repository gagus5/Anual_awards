import { Injectable, computed, signal } from '@angular/core';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';

const SESSION_MS = 30 * 60 * 1000;   // duración de la sesión: 30 minutos desde que se introduce el código

export interface Cat { id: number; name: string; description: string | null; }
export interface MediaItem { category_id: number; label: string | null; caption: string | null; kind: string; path: string; }
export const mkey = (cat: number, name: string) => `${cat}|${name.trim().toLowerCase()}`;
export function mediaBy<T extends { category_id: number; label: string | null }>(rows: T[]) {
  const by: Record<string, T[]> = {};
  for (const r of rows) if (r.label) (by[mkey(r.category_id, r.label)] ||= []).push(r);
  return by;
}
export const LABELS: Record<string, string> = { votacion_1: 'Nominaciones', resultado_1: 'Nominados', votacion_2: 'Votación final', resultado_2: 'Ganadores', admin: 'Admin', usuarios: 'Usuarios', medios: 'Medios' };
export const group = <T extends Record<string, any>>(rows: T[], key: keyof T) =>
  rows.reduce((o, r) => ((o[r[key]] ||= []).push(r), o), {} as Record<number, T[]>);

@Injectable({ providedIn: 'root' })
export class Api {
  private sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  private code = '';
  private exp = 0;                       // instante (ms) en que caduca la sesión de este navegador
  private timer?: ReturnType<typeof setTimeout>;
  expired = signal(false);               // true si la sesión se cerró por caducidad
  blocked = signal(false);               // true si un admin deshabilitó o cambió el código durante la sesión
  me = signal<{ name: string; role: string } | null>(null);
  pages = signal<Record<string, boolean>>({});
  cats = signal<Cat[]>([]);
  tab = signal('');
  tabs = computed(() => {
    const t = ['votacion_1', 'resultado_1', 'votacion_2', 'resultado_2'].filter(k => this.pages()[k]);
    return this.me()?.role === 'admin' ? [...t, 'admin', 'usuarios', 'medios'] : t;
  });
  current = computed(() => (this.tabs().includes(this.tab()) ? this.tab() : this.tabs()[0] ?? ''));

  async rpc<T = any>(fn: string, args: object = {}): Promise<T> {
    const { data, error } = await this.sb.rpc(fn, { p_code: this.code, ...args });
    if (error) {
      if (this.me() && /deshabilitado|Código no válido/i.test(error.message)) { this.logout(); this.blocked.set(true); }   // código deshabilitado o cambiado en plena sesión
      throw new Error(error.message);
    }
    return data as T;
  }
  mediaUrl(path: string) { return `${SUPABASE_URL}/storage/v1/object/public/resultados/${encodeURIComponent(path)}`; }
  // Código guardado en este navegador, solo si la sesión no ha caducado
  saved(): string | null {
    try {
      const c = localStorage.getItem('ca_code');
      const e = Number(localStorage.getItem('ca_exp') ?? 0);
      if (c && e > Date.now()) { this.exp = e; return c; }
      if (c) { this.clearStore(); this.expired.set(true); }
    } catch { /* sin almacenamiento */ }
    return null;
  }
  private clearStore() { try { localStorage.removeItem('ca_code'); localStorage.removeItem('ca_exp'); } catch { /* */ } }
  // renew=true: entrada con el código escrito (empiezan 30 min nuevos). false: se recupera la sesión guardada y conserva su caducidad.
  async login(code: string, renew = true) {
    this.code = code;
    try {
      const d = await this.rpc('bootstrap');
      if (renew || !this.exp) this.exp = Date.now() + SESSION_MS;
      try { localStorage.setItem('ca_code', code); localStorage.setItem('ca_exp', String(this.exp)); } catch { /* sin almacenamiento */ }
      this.pages.set(d.pages ?? {}); this.cats.set(d.cats); this.me.set({ name: d.name, role: d.role });
      this.expired.set(false);
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.expire(), Math.max(0, this.exp - Date.now()));
    } catch (e) { this.code = ''; throw e; }
  }
  logout() { clearTimeout(this.timer); this.code = ''; this.exp = 0; this.clearStore(); this.me.set(null); this.tab.set(''); this.expired.set(false); this.blocked.set(false); }
  private expire() { this.logout(); this.expired.set(true); }
  // Se llama al volver a la pestaña y cada 30 s: los temporizadores se retrasan si el equipo duerme o la pestaña está en segundo plano
  checkExpiry() { if (this.me() && Date.now() >= this.exp) this.expire(); }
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