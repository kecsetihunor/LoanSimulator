import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { LoanStore } from '@core/loan/loan-store';
import { CalculatorPage } from '@app/features/calculator/calculator.page';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'calculator' },
  { path: 'calculator', component: CalculatorPage, title: $localize`:@@title.calculator:Calculator de credit · Simulator credite` },
  {
    path: 'repayment',
    loadComponent: () => import('@app/features/repayment/repayment.page').then(m => m.RepaymentPage),
    title: $localize`:@@title.repayment:Rambursare anticipată · Simulator credite`
  },
  {
    path: 'offers',
    loadComponent: () => import('@app/features/offers/offers.page').then(m => m.OffersPage),
    title: $localize`:@@title.offers:Compară oferte · Simulator credite`
  },
  {
    path: 'about',
    loadComponent: () => import('@app/features/about/about.page').then(m => m.AboutPage),
    title: $localize`:@@title.about:Despre · Simulator credite`
  },
  {
    path: 'my-loan',
    loadComponent: () => import('@app/features/my-loan/my-loan.page').then(m => m.MyLoanPage),
    title: $localize`:@@title.myLoan:Creditul meu · Simulator credite`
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
