import { ChangeDetectionStrategy, Component } from '@angular/core';
import { LucideCalculator } from '@lucide/angular';

/** Shown instead of results while the loan details are incomplete. */
@Component({
  selector: 'app-empty-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideCalculator],
  template: `
    <div class="flex min-h-64 flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-8 text-center">
      <div class="flex size-12 items-center justify-center rounded-full bg-muted">
        <svg lucideCalculator class="size-6 text-muted-foreground"></svg>
      </div>
      <h2 class="font-semibold" i18n="@@empty.title">Completează detaliile creditului</h2>
      <p class="max-w-sm text-sm text-muted-foreground" i18n="@@empty.description">Ai nevoie de sumă, perioadă și dobândă. Câmpurile marcate cu roșu au o valoare în afara limitelor.</p>
    </div>
  `
})
export class EmptyStateComponent {}
