import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { LoanStore } from '@core/loan/loan-store';
import { CalculatorPage } from '@app/features/calculator/calculator.page';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'calculator' },
  { path: 'calculator', component: CalculatorPage, title: $localize`:@@title.calculator:Calculator de credit` },
  {
    path: 'repayment',
    loadComponent: () => import('@app/features/repayment/repayment.page').then(m => m.RepaymentPage),
    title: $localize`:@@title.repayment:Rambursare anticipată · Calculator de credit`
  },
  {
    path: 'offers',
    loadComponent: () => import('@app/features/offers/offers.page').then(m => m.OffersPage),
    title: $localize`:@@title.offers:Compară oferte · Calculator de credit`
  },
  {
    path: 'refinance',
    loadComponent: () => import('@app/features/refinance/refinance.page').then(m => m.RefinancePage),
    title: $localize`:@@title.refinance:Refinanțare · Calculator de credit`
  },
  {
    path: 'about',
    loadComponent: () => import('@app/features/about/about.page').then(m => m.AboutPage),
    title: $localize`:@@title.about:Despre · Calculator de credit`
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
