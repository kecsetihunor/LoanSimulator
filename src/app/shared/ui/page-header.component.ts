import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="grid gap-2 pb-6 md:pb-8">
      <h1 class="text-2xl font-semibold tracking-tight sm:text-3xl">{{ title() }}</h1>
      <p class="max-w-2xl text-muted-foreground">{{ description() }}</p>
    </header>
  `
})
export class PageHeaderComponent {
  readonly title = input.required<string>();
  readonly description = input('');
}
