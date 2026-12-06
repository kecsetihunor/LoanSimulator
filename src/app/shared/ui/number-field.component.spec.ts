import { Component, LOCALE_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NumberFieldComponent } from './number-field.component';

@Component({
  imports: [NumberFieldComponent],
  template: `<app-number-field label="Rate" [(value)]="value" suffix="%" hint="Yearly" error="Too high" [invalid]="invalid()" />`
})
class Host {
  readonly value = signal<number | null>(5.5);
  readonly invalid = signal(false);
}

describe('NumberFieldComponent', () => {
  async function setup() {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'en-US' }] });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    const type = async (text: string) => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    return { fixture, host: fixture.componentInstance, input, type };
  }

  it('shows the label, value, unit and hint', async () => {
    const { fixture, input } = await setup();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('label')!.textContent).toBe('Rate');
    expect(el.querySelector('label')!.htmlFor).toBe(input.id);
    expect(input.value).toBe('5.5');
    expect(el.textContent).toContain('%');
    expect(el.querySelector('.hint')!.textContent).toBe('Yearly');
  });

  it('accepts a comma as decimal separator and keeps the typed text', async () => {
    const { host, input, type } = await setup();
    await type('6,25');
    expect(host.value()).toBe(6.25);
    expect(input.value).toBe('6,25');
  });

  it('sets null while the text is not a number', async () => {
    const { host, type } = await setup();
    await type('');
    expect(host.value()).toBeNull();
    await type('abc');
    expect(host.value()).toBeNull();
  });

  it('shows changes made outside the field', async () => {
    const { fixture, host, input } = await setup();
    host.value.set(7);
    await fixture.whenStable();
    expect(input.value).toBe('7');
  });

  it('groups thousands at rest and drops the grouping while editing', async () => {
    const { fixture, host, input } = await setup();
    host.value.set(123456.78);
    await fixture.whenStable();
    expect(input.value).toBe('123,456.78');
    input.dispatchEvent(new Event('focus'));
    await fixture.whenStable();
    expect(input.value).toBe('123456.78');
    input.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(input.value).toBe('123,456.78');
    expect(host.value()).toBe(123456.78);
  });

  it('marks a required field and says why while it is empty', async () => {
    const fixture = TestBed.createComponent(NumberFieldComponent);
    fixture.componentRef.setInput('label', 'Rate');
    fixture.componentRef.setInput('required', true);
    fixture.componentRef.setInput('missing', 'Needed');
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('label')!.textContent).toBe('Rate*');
    expect(el.querySelector('input')!.getAttribute('aria-required')).toBe('true');
    expect(el.querySelector('.hint')!.textContent).toBe('Needed');
    fixture.componentRef.setInput('value', 5);
    await fixture.whenStable();
    expect(el.querySelector('.hint')).toBeNull();
  });

  it('shows the error instead of the hint when invalid', async () => {
    const { fixture, host, input } = await setup();
    host.invalid.set(true);
    await fixture.whenStable();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(fixture.nativeElement.querySelector('.error').textContent).toBe('Too high');
    expect(fixture.nativeElement.querySelector('.hint')).toBeNull();
  });
});
