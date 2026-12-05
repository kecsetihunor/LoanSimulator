import { ChangeDetectionStrategy, Component, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { LucideCheck, LucideLink } from '@lucide/angular';
import { LoanStore } from '@core/loan/loan-store';
import { OfferStore } from '@core/loan/offer-store';

/** Copies a link that opens this page with the same loan filled in. */
@Component({
  selector: 'app-share-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideLink, LucideCheck],
  host: { class: 'relative' },
  template: `
    <button type="button" class="btn btn-outline btn-sm" (click)="copy()">
      @if (copied()) {
        <svg lucideCheck class="text-success"></svg>
        <span i18n="@@share.copied">Link copiat</span>
      } @else {
        <svg lucideLink></svg>
        <span i18n="@@share.copy">Copiază linkul</span>
      }
    </button>
    <span class="sr-only" aria-live="polite">{{ copied() ? copiedText : '' }}</span>

    <!-- When the browser does not allow copying, the link is shown selected, to copy by hand. -->
    @if (manual(); as link) {
      <div class="absolute right-0 z-30 mt-2 grid w-[min(28rem,calc(100vw-2rem))] gap-2 rounded-lg border bg-popover p-3 text-popover-foreground shadow-md">
        <label class="text-sm" [for]="'share-link'" i18n="@@share.manual">Copiază linkul de aici:</label>
        <input #field id="share-link" class="input text-xs" readonly [value]="link" (blur)="manual.set(null)" (keydown.escape)="manual.set(null)" />
      </div>
    }
  `
})
export class ShareButtonComponent {
  private readonly store = inject(LoanStore);
  /** Include the early repayment as well. */
  readonly withRepayment = input(false);
  /** Include the offers being compared. */
  readonly withOffers = input(false);
  private readonly offers = inject(OfferStore);

  protected readonly copied = signal(false);
  protected readonly manual = signal<string | null>(null);
  protected readonly copiedText = $localize`:@@share.copied:Link copiat`;
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private timer?: ReturnType<typeof setTimeout>;

  /** The address of this page with the loan in its query. */
  link(): string {
    const params = this.store.linkParams(this.withRepayment());
    if (this.withOffers()) this.offers.linkParams().forEach((value, key) => params.append(key, value));
    return `${location.origin}${location.pathname}?${params}`;
  }

  protected async copy(): Promise<void> {
    const link = this.link();
    if (await writeClipboard(link)) {
      this.manual.set(null);
      this.copied.set(true);
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.copied.set(false), 2000);
    } else {
      this.manual.set(link);
      setTimeout(() => this.field()?.nativeElement.select());
    }
  }
}

/** Clipboard API first, then the older copy command; false when the browser allows neither. */
async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      area.remove();
    }
  }
}
