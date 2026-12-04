import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideCalculator, LucideFileDown, LucidePiggyBank, LucideLanguages, LucideSunMoon, LucideTrendingDown } from '@lucide/angular';
import { PageHeaderComponent } from '@app/shared/ui/page-header.component';

/** What the app does and how the numbers are calculated. */
@Component({
  selector: 'app-about-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, PageHeaderComponent, LucideCalculator, LucideFileDown, LucidePiggyBank, LucideLanguages, LucideSunMoon, LucideTrendingDown],
  template: `
    <app-page-header
      i18n-title="@@about.title" title="Despre aplicație"
      i18n-description="@@about.description"
      description="Simulator credite te ajută să înțelegi cât te costă un credit și cum îl poți plăti mai ieftin. Totul se calculează în browser; nu trimitem datele tale nicăieri." />

    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <a routerLink="/calculator" class="card gap-3 transition-colors hover:bg-accent/50">
        <div class="card-header">
          <svg lucideCalculator class="size-5 text-muted-foreground"></svg>
          <h2 class="card-title" i18n="@@about.calculatorTitle">Calculator de credit</h2>
        </div>
        <p class="card-content text-sm text-muted-foreground" i18n="@@about.calculatorText">Rata lunară, dobânda totală și DAE estimată, cu rate egale și descrescătoare puse față în față.</p>
      </a>
      <div class="card gap-3">
        <div class="card-header">
          <svg lucideTrendingDown class="size-5 text-muted-foreground"></svg>
          <h2 class="card-title" i18n="@@about.variableTitle">Dobândă fixă, apoi variabilă</h2>
        </div>
        <p class="card-content text-sm text-muted-foreground" i18n="@@about.variableText">Ca la creditele ipotecare din România: rata se recalculează pe soldul rămas când se schimbă dobânda.</p>
      </div>
      <a routerLink="/repayment" class="card gap-3 transition-colors hover:bg-accent/50">
        <div class="card-header">
          <svg lucidePiggyBank class="size-5 text-muted-foreground"></svg>
          <h2 class="card-title" i18n="@@about.repaymentTitle">Rambursare anticipată</h2>
        </div>
        <p class="card-content text-sm text-muted-foreground" i18n="@@about.repaymentText">Plătește în plus în orice lună și compară: perioadă mai scurtă sau rată mai mică.</p>
      </a>
      <div class="card gap-3">
        <div class="card-header">
          <svg lucideFileDown class="size-5 text-muted-foreground"></svg>
          <h2 class="card-title" i18n="@@about.pdfTitle">Scadențar și PDF</h2>
        </div>
        <p class="card-content text-sm text-muted-foreground" i18n="@@about.pdfText">Vezi fiecare lună sau totalurile pe an și descarcă scadențarul ca PDF.</p>
      </div>
      <div class="card gap-3">
        <div class="card-header">
          <svg lucideLanguages class="size-5 text-muted-foreground"></svg>
          <h2 class="card-title" i18n="@@about.languagesTitle">Română și engleză</h2>
        </div>
        <p class="card-content text-sm text-muted-foreground" i18n="@@about.languagesText">Schimbă limba și moneda din meniu oricând; datele introduse rămân.</p>
      </div>
      <div class="card gap-3">
        <div class="card-header">
          <svg lucideSunMoon class="size-5 text-muted-foreground"></svg>
          <h2 class="card-title" i18n="@@about.themeTitle">Temă luminoasă sau întunecată</h2>
        </div>
        <p class="card-content text-sm text-muted-foreground" i18n="@@about.themeText">Urmează automat setarea sistemului sau alege tu tema.</p>
      </div>
    </div>

    <section class="mt-10 grid max-w-3xl gap-3 text-sm text-muted-foreground">
      <h2 class="text-lg font-semibold text-foreground" i18n="@@about.methodTitle">Cum calculăm</h2>
      <p i18n="@@about.methodAnnuity">Rate egale: rata (fără asigurare) se calculează cu formula anuității pe soldul și lunile rămase. Se recalculează doar când se schimbă dobânda sau când alegi o rată mai mică după o rambursare.</p>
      <p i18n="@@about.methodLinear">Rate descrescătoare: plătești aceeași parte din principal în fiecare lună, iar dobânda se calculează pe soldul rămas.</p>
      <p i18n="@@about.methodInsurance">Asigurarea este un procent lunar din soldul rămas. DAE estimată include dobânda și asigurarea, dar nu comisioanele băncii, așa că DAE din oferta băncii poate fi mai mare.</p>
      <p i18n="@@about.disclaimer">Rezultatele sunt orientative. Pentru o ofertă exactă, întreabă banca.</p>
    </section>
  `
})
export class AboutPage {}
