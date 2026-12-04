import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideRouter } from '@angular/router';
import { SidebarComponent } from './sidebar.component';

describe('SidebarComponent', () => {
  let component: SidebarComponent;
  let fixture: ComponentFixture<SidebarComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [provideRouter([])]
    })
      .compileComponents();

    fixture = TestBed.createComponent(SidebarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('SidebarComponent language switch', () => {
  function switchFrom(pathname: string, locale: string): string {
    const document = { location: { pathname, href: '' } };
    const sidebar = TestBed.runInInjectionContext(() => new SidebarComponent('ro', document as unknown as Document));
    vi.spyOn(console, 'log').mockReturnValue(undefined);

    sidebar.switchLanguage(locale);

    return document.location.href;
  }

  it('adds the /en prefix for English', () => {
    expect(switchFrom('/repayment', 'en')).toBe('/en/repayment');
  });

  it('removes the prefix for Romanian', () => {
    expect(switchFrom('/en/repayment', 'ro')).toBe('/repayment');
  });
});
