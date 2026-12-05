import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, effect, inject, input, model, signal, untracked } from '@angular/core';
import { parseNumber } from '../format/format';

let nextId = 0;

/**
 * Text box for numbers that accepts comma or dot decimals and shows an optional unit on the right.
 * Written the page's way ("141.083,16") while at rest, without thousands separators while being edited.
 */
@Component({
  selector: 'app-number-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-2">
      <label class="label" [for]="id">{{ label() }}@if (required()) {<span class="-ml-1.5 text-amber-600 dark:text-amber-400" aria-hidden="true">*</span>}</label>
      <div class="relative">
        <input
          class="input num"
          [class.pr-12]="suffix()"
          [class.border-amber-500]="isMissing()"
          [attr.aria-required]="required() || null"
          [id]="id"
          [value]="text()"
          (input)="onInput($any($event.target).value)"
          (focus)="onFocus()"
          (blur)="onBlur()"
          [attr.inputmode]="integer() ? 'numeric' : 'decimal'"
          [attr.aria-invalid]="invalid() || null"
          [attr.aria-describedby]="hint() || isMissing() ? id + '-hint' : null"
          [placeholder]="placeholder()"
          autocomplete="off" />
        @if (suffix()) {
          <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">{{ suffix() }}</span>
        }
      </div>
      @if (invalid() && error()) {
        <p class="error" [id]="id + '-hint'">{{ error() }}</p>
      } @else if (isMissing()) {
        <p class="hint text-amber-600 dark:text-amber-400" [id]="id + '-hint'">{{ missing() }}</p>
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
  /** Marks the label with an asterisk. */
  readonly required = input(false);
  /** Shown, with an amber border, while a required field is empty. */
  readonly missing = input('');
  protected readonly isMissing = computed(() => this.required() && !this.invalid() && this.value() === null && !!this.missing());

  protected readonly text = signal('');
  private readonly locale = inject(LOCALE_ID);
  private focused = false;

  constructor() {
    // Show outside changes (slider, reset) without disturbing what the visitor is typing.
    effect(() => {
      const value = this.value();
      untracked(() => {
        if (this.parse(this.text()) !== value) this.show(value);
      });
    });
  }

  protected onInput(text: string): void {
    this.text.set(text);
    this.value.set(this.parse(text));
  }

  protected onFocus(): void {
    this.focused = true;
    const value = this.value();
    if (value !== null) this.show(value);
  }

  protected onBlur(): void {
    this.focused = false;
    const value = this.value();
    if (value !== null) this.show(value);
  }

  private parse(text: string): number | null {
    return parseNumber(text, this.locale);
  }

  private show(value: number | null): void {
    this.text.set(value === null ? '' : value.toLocaleString(this.locale, { maximumFractionDigits: 10, useGrouping: !this.focused }));
  }
}
