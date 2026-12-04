import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('toggles the mobile sidebar and expands it when opening', () => {
    const app = TestBed.createComponent(AppComponent).componentInstance;
    app.sidebarCollapsed = true;

    app.onClick();

    expect(app.sidebarOpen).toBe(true);
    expect(app.sidebarCollapsed).toBe(false);
  });

  it('closes the mobile sidebar when it is collapsed from inside', () => {
    const app = TestBed.createComponent(AppComponent).componentInstance;
    app.sidebarOpen = true;

    app.onSidebarToggle(true);

    expect(app.sidebarCollapsed).toBe(true);
    expect(app.sidebarOpen).toBe(false);
  });
});
