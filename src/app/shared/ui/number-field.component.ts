import { ChangeDetectionStrategy, Component, effect, input, model, signal } from '@angular/core';
import { parseNumber } from '../format/format';

let nextId = 0;

/** Text box for numbers that accepts comma or dot decimals and shows an optional unit on the right. */
@Component({
  selector: 'app-number-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-2">
      <label class="label" [for]="id">{{ label() }}</label>
      <div class="relative">
        <input
          class="input num"
          [class.pr-12]="suffix()"
          [id]="id"
          [value]="text()"
          (input)="onInput($any($event.target).value)"
          (blur)="onBlur()"
          [attr.inputmode]="integer() ? 'numeric' : 'decimal'"
          [attr.aria-invalid]="invalid() || null"
          [attr.aria-describedby]="hint() ? id + '-hint' : null"
          [placeholder]="placeholder()"
          autocomplete="off" />
        @if (suffix()) {
          <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">{{ suffix() }}</span>
        }
      </div>
      @if (invalid() && error()) {
        <p class="error" [id]="id + '-hint'">{{ error() }}</p>
      } @else if (hint()) {
        <p class="hint" [id]="id + '-hint'">{{ hint() }}</p>
      }
    </div>
  `
})
export class NumberFieldComponent {
  readonly id = `number-field-${nextId++}`;
  readonly label = input.required<string>();
  readonly value = model<number | null>(null);
  readonly suffix = input<string>('');
  readonly hint = input<string>('');
  readonly error = input<string>('');
  readonly placeholder = input<string>('');
  readonly integer = input(false);
  readonly invalid = input(false);

  protected readonly text = signal('');

  constructor() {
    // Show outside changes (slider, reset) without disturbing what the visitor is typing.
    effect(() => {
      const value = this.value();
      if (parseNumber(this.text()) !== value) {
        this.text.set(value === null ? '' : String(value));
      }
    });
  }

  protected onInput(text: string): void {
    this.text.set(text);
    this.value.set(parseNumber(text));
  }

  protected onBlur(): void {
    const value = this.value();
    if (value !== null) this.text.set(String(value));
  }
}
