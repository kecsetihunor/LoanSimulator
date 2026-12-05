import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

export interface SegmentOption<T> {
  value: T;
  label: string;
  /** Shorter text for phones; the full label stays the accessible name. */
  short?: string;
}

/** Tabs-style choice between a few options (shadcn "Tabs" list). Arrow keys move between options. */
@Component({
  selector: 'app-segmented',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="radiogroup" [attr.aria-label]="label()"
         class="inline-flex h-9 w-full items-center justify-center rounded-lg bg-muted p-[3px] text-muted-foreground"
         [class.sm:w-fit]="!stretch()">
      @for (option of options(); track option.value; let i = $index) {
        <button type="button" role="radio"
                [attr.aria-checked]="option.value === value()"
                [attr.aria-label]="option.short ? option.label : null"
                [tabindex]="option.value === value() ? 0 : -1"
                (click)="value.set(option.value)"
                (keydown)="onKey($event, i)"
                class="inline-flex h-full flex-1 items-center justify-center rounded-md border border-transparent px-2 text-[13px] font-medium sm:px-3 sm:text-sm whitespace-nowrap transition-[color,box-shadow] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                [class]="option.value === value() ? 'bg-background text-foreground shadow-sm dark:border-input dark:bg-input/30' : 'hover:text-foreground'">
          @if (option.short) {
            <span class="sm:hidden" aria-hidden="true">{{ option.short }}</span>
            <span class="max-sm:hidden">{{ option.label }}</span>
          } @else {
            {{ option.label }}
          }
        </button>
      }
    </div>
  `
})
export class SegmentedComponent<T> {
  readonly label = input('');
  readonly options = input.required<SegmentOption<T>[]>();
  readonly value = model.required<T>();
  readonly stretch = input(false);

  protected onKey(event: KeyboardEvent, index: number): void {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const options = this.options();
    const next = (index + step + options.length) % options.length;
    this.value.set(options[next].value);
    const buttons = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll('button');
    buttons?.[next]?.focus();
  }
}
