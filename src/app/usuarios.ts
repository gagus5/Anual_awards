import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from './api';

interface Person { id: string; name: string; role: string; enabled: boolean; me: boolean; }

@Component({
  selector: 'app-usuarios', imports: [FormsModule],
  template: `
  @if (issued(); as i) {
    <div class="alert alert-warning" role="alert">
      <div class="d-flex justify-content-between align-items-start gap-2">
        <div><b>Código de {{ i.name }}</b><div class="small">Cópialo ahora y pásaselo por privado: no se vuelve a mostrar.</div></div>
        <button type="button" class="btn-close" aria-label="Cerrar" (click)="issued.set(null)"></button>
      </div>
      <div class="input-group mt-2">
        <input class="form-control font-monospace" readonly [value]="i.code" (focus)="$any($event.target).select()" aria-label="Código generado">
        <button type="button" class="btn btn-primary" (click)="copy(i.code)">{{ copied() ? '✓ Copiado' : 'Copiar' }}</button>
      </div>
    </div>
  }
  @if (err()) { <div class="alert alert-danger" role="alert">{{ err() }}</div> }

  <div class="card mb-3"><div class="card-body">
    <h2>Nuevo usuario</h2>
    <p class="text-body-secondary">Se genera un código aleatorio de 32 caracteres. En la base de datos solo se guarda su huella, así que se muestra una única vez.</p>
    <div class="row g-2">
      <div class="col-12 col-md-6"><input type="text" class="form-control" maxlength="40" placeholder="Nombre" aria-label="Nombre" [(ngModel)]="newName" (keydown.enter)="create()"></div>
      <div class="col-6 col-md-3">
        <select class="form-select" aria-label="Rol" [(ngModel)]="newRole"><option value="votante">Votante</option><option value="admin">Admin</option></select>
      </div>
      <div class="col-6 col-md-3"><button type="button" class="btn btn-primary w-100" [disabled]="busy()" (click)="create()">Crear usuario</button></div>
    </div>
  </div></div>

  <div class="card mb-3"><div class="card-body">
    <h2>Usuarios <small class="text-body-secondary fs-6">{{ people().length }} · {{ enabledCount() }} habilitados</small></h2>
    <p class="text-body-secondary">Un código deshabilitado no puede entrar en la web hasta que lo habilites, pero sigue contando en «han votado todos»: mientras no vote, los ganadores no se publican solos (usa «Ganadores (forzar publicación)» en Admin si no quieres esperar). Sus nominaciones y votos se conservan.</p>
    <ul class="list-group list-group-flush">
      @for (p of people(); track p.id) {
        <li class="list-group-item px-0">
          <div class="d-flex flex-wrap align-items-center gap-2">
            <div class="me-auto"><b>{{ p.name }}</b>@if (p.me) { <small class="text-body-secondary ms-1">(tú)</small> }</div>
            <select class="form-select form-select-sm w-auto" [disabled]="p.me" (change)="setRole(p, $any($event.target).value)" [attr.aria-label]="'Rol de ' + p.name">
              <option value="votante" [selected]="p.role === 'votante'">Votante</option>
              <option value="admin" [selected]="p.role === 'admin'">Admin</option>
            </select>
            <span class="form-check form-switch m-0 d-flex align-items-center gap-2">
              <input class="form-check-input m-0" type="checkbox" role="switch" [id]="'u' + p.id" [checked]="p.enabled" [disabled]="p.me" (change)="setEnabled(p, $event)">
              <label class="form-check-label small" [for]="'u' + p.id">{{ p.enabled ? 'Habilitado' : 'Deshabilitado' }}</label>
            </span>
            <button type="button" class="btn btn-sm btn-outline-secondary" [disabled]="p.me" (click)="reset(p)">🔑 Nuevo código</button>
            <button type="button" class="btn btn-sm btn-outline-danger" [disabled]="p.me" (click)="remove(p)">🗑 Eliminar</button>
          </div>
        </li>
      } @empty { <li class="list-group-item px-0 text-body-secondary">Sin usuarios.</li> }
    </ul>
  </div></div>`,
})
export class Usuarios implements OnInit {
  api = inject(Api);
  people = signal<Person[]>([]);
  enabledCount = computed(() => this.people().filter(p => p.enabled).length);
  issued = signal<{ name: string; code: string } | null>(null);
  copied = signal(false);
  err = signal('');
  busy = signal(false);
  newName = '';
  newRole = 'votante';

  ngOnInit() { return this.load(); }
  private async load() { try { this.people.set(await this.api.rpc<Person[]>('admin_people')); } catch (e) { this.err.set((e as Error).message); } }
  private async run(fn: () => Promise<unknown>) {
    this.err.set('');
    try { await fn(); } catch (e) { this.err.set((e as Error).message); }
    await this.load();
  }
  async create() {
    const name = this.newName.trim();
    if (!name) return this.err.set('Escribe un nombre.');
    this.busy.set(true);
    await this.run(async () => {
      const code = await this.api.rpc<string>('admin_create_user', { p_name: name, p_role: this.newRole });
      this.issued.set({ name, code }); this.copied.set(false); this.newName = ''; this.newRole = 'votante';
    });
    this.busy.set(false);
  }
  setEnabled(p: Person, ev: Event) { return this.run(() => this.api.rpc('admin_set_enabled', { p_id: p.id, p_on: (ev.target as HTMLInputElement).checked })); }
  setRole(p: Person, role: string) { return this.run(() => this.api.rpc('admin_set_role', { p_id: p.id, p_role: role })); }
  async reset(p: Person) {
    if (!confirm(`¿Generar un código nuevo para ${p.name}? El anterior dejará de funcionar.`)) return;
    await this.run(async () => { this.issued.set({ name: p.name, code: await this.api.rpc<string>('admin_reset_code', { p_id: p.id }) }); this.copied.set(false); });
  }
  async remove(p: Person) {
    if (!confirm(`¿Eliminar a ${p.name}? Se borran también sus nominaciones y votos, y no se puede deshacer.`)) return;
    await this.run(() => this.api.rpc('admin_delete_user', { p_id: p.id }));
  }
  async copy(code: string) { try { await navigator.clipboard.writeText(code); this.copied.set(true); } catch { this.err.set('No se pudo copiar: selecciona el código y cópialo a mano.'); } }
}