import { AfterViewInit, Component, ElementRef, OnDestroy, ViewEncapsulation, signal, viewChild } from '@angular/core';

@Component({
  selector: 'app-carousel',
  encapsulation: ViewEncapsulation.None,
  styleUrl: './carousel.scss',
  template: `
  <div class="car">
    @if (canL()) { <button type="button" class="car-btn l" (click)="go(-1)" aria-label="Anteriores">‹</button> }
    <div class="car-track" #track tabindex="0" role="region" aria-label="Candidatos" (scroll)="update()"><ng-content /></div>
    @if (canR()) { <button type="button" class="car-btn r" (click)="go(1)" aria-label="Siguientes">›</button> }
  </div>`,
})
export class Carousel implements AfterViewInit, OnDestroy {
  track = viewChild.required<ElementRef<HTMLElement>>('track');
  canL = signal(false);
  canR = signal(false);
  private ro?: ResizeObserver;
  private mo?: MutationObserver;

  ngAfterViewInit() {
    const el = this.track().nativeElement;
    this.ro = new ResizeObserver(() => this.update()); this.ro.observe(el);
    this.mo = new MutationObserver(() => this.update()); this.mo.observe(el, { childList: true });
    setTimeout(() => this.update());
  }
  ngOnDestroy() { this.ro?.disconnect(); this.mo?.disconnect(); }
  update() {
    const el = this.track().nativeElement;
    this.canL.set(el.scrollLeft > 2);
    this.canR.set(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }
  go(d: number) { const el = this.track().nativeElement; el.scrollBy({ left: d * el.clientWidth * 0.85, behavior: 'smooth' }); }
}