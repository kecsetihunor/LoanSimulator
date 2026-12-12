import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Page title and description, with room for actions (projected content) on the right. */
@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="flex flex-col gap-4 pb-6 sm:flex-row sm:items-end sm:justify-between md:pb-8">
      <div class="grid gap-2">
        <h1 class="text-[26px] leading-8 font-bold tracking-tight sm:text-[32px] sm:leading-[38px]">{{ title() }}</h1>
        <p class="max-w-2xl text-muted-foreground">{{ description() }}</p>
      </div>
      <div class="flex shrink-0 gap-2 empty:hidden"><ng-content /></div>
    </header>
  `
})
export class PageHeaderComponent {
  readonly title = input.required<string>();
  readonly description = input('');
}
