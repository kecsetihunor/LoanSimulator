import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

let nextId = 0;

/** shadcn-style switch with a label and an optional description. */
@Component({
  selector: 'app-switch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex items-start justify-between gap-4">
      <div class="grid gap-1">
        <label class="label" [for]="id">{{ label() }}</label>
        @if (description()) {
          <p class="hint">{{ description() }}</p>
        }
      </div>
      <button
        type="button"
        role="switch"
        [id]="id"
        [attr.aria-checked]="checked()"
        (click)="checked.set(!checked())"
        class="peer inline-flex h-[1.15rem] w-8 shrink-0 items-center rounded-full border border-transparent shadow-xs transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        [class]="checked() ? 'bg-primary' : 'bg-input dark:bg-input/80'">
        <span
          class="pointer-events-none block size-4 rounded-full ring-0 transition-transform"
          [class]="checked() ? 'translate-x-[calc(100%-2px)] bg-background dark:bg-primary-foreground' : 'translate-x-0 bg-background dark:bg-foreground'"></span>
      </button>
    </div>
  `
})
export class SwitchComponent {
  readonly id = `switch-${nextId++}`;
  readonly label = input.required<string>();
  readonly description = input('');
  readonly checked = model(false);
}
