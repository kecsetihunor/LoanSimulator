import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { LoanStore } from '@core/loan/loan-store';
import { CalculatorPage } from '@app/features/calculator/calculator.page';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'calculator' },
  {
    path: 'calculator',
    component: CalculatorPage,
    title: $localize`:@@title.calculator:Calculator de credit`,
    data: { description: $localize`:@@description.calculator:Calculează rata lunară, dobânda totală și graficul de rambursare al creditului, cu dobândă fixă sau variabilă, rate egale sau descrescătoare.` }
  },
  {
    path: 'repayment',
    loadComponent: () => import('@app/features/repayment/repayment.page').then(m => m.RepaymentPage),
    title: $localize`:@@title.repayment:Rambursare anticipată | Calculator de credit`,
    data: { description: $localize`:@@description.repayment:Vezi cât economisești cu o rambursare anticipată: termini mai devreme sau plătești o rată mai mică, cu plăți o dată, lunar sau anual.` }
  },
  {
    path: 'offers',
    loadComponent: () => import('@app/features/offers/offers.page').then(m => m.OffersPage),
    title: $localize`:@@title.offers:Compară oferte | Calculator de credit`,
    data: { description: $localize`:@@description.offers:Compară ofertele de credit ale băncilor după costul total: dobândă, asigurare, comisioane și perioada cu dobândă fixă.` }
  },
  {
    path: 'refinance',
    loadComponent: () => import('@app/features/refinance/refinance.page').then(m => m.RefinancePage),
    title: $localize`:@@title.refinance:Refinanțare | Calculator de credit`,
    data: { description: $localize`:@@description.refinance:Află dacă merită să refinanțezi creditul: costul total de azi până la ultima rată, cu tot cu costurile mutării.` }
  },
  {
    path: 'about',
    loadComponent: () => import('@app/features/about/about.page').then(m => m.AboutPage),
    title: $localize`:@@title.about:Despre | Calculator de credit`,
    data: { description: $localize`:@@description.about:Despre calculatorul de credit: cum calculează și de ce datele tale rămân în browser.` }
  },
  // Addresses of the previous version.
  { path: 'simple', redirectTo: 'calculator' },
  {
    path: 'advanced',
    redirectTo: () => {
      inject(LoanStore).update({ variable: true });
      return 'calculator';
    }
  },
  { path: '**', redirectTo: 'calculator' }
];
