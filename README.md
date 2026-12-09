# Loan Simulator

A fast, clean loan calculator built with Angular and styled in the [shadcn/ui](https://ui.shadcn.com/) design language. Calculate payments, plan early repayments and compare bank offers, in Romanian, Hungarian and English.

Live: [loan.hunorlab.com](https://loan.hunorlab.com)

## Features

**Calculator**
- Fixed rate, or fixed then variable (typical for Romanian mortgages)
- Equal (annuity) and decreasing payments side by side, with the savings shown
- Total interest, total cost and estimated APR (DAE)
- Optional life insurance, calculated on the remaining balance
- Dated schedules (monthly or yearly), PDF export and shareable links

**Early repayment**
- One-off, monthly or yearly extra payments, or a repeat every few months
- Choose a **shorter term** or a **lower payment**, and see both schedules with a balance chart

**Compare offers**
- Enter several bank offers (fees, insurance, early repayment fee, variable rate) and rank them
- Save, share, export to PDF or open any offer in the calculator

**My loan**
- A personal page that follows a real bank schedule: countdown to the next debit and prepayment simulation
- Data is loaded at runtime from a private, authenticated location and is **not part of this repository or the public build**

**Design**
- shadcn/ui-style components, Geist fonts, emerald accent
- Light, dark and system themes
- Responsive, with a slide-in menu on phones

## Tech stack

| | |
|:--|:--|
| Angular 22 | Standalone components, signals, zoneless, built-in control flow |
| Tailwind CSS 4 | Styling with shadcn/ui design tokens |
| Angular CDK, Lucide | Accessible menus, icons |
| pdfmake | PDF export, loaded on demand |
| `@angular/localize` | i18n: Romanian (source), Hungarian, English |
| Vitest | Unit tests |

## Getting started

Requires Node `^22.22.3` or `^24.15` and npm 10+.

```bash
git clone https://github.com/kecsetihunor/LoanSimulator.git
cd LoanSimulator
npm install
npm start          # http://localhost:4200 (Romanian)
npm test           # unit tests
npm run build      # production build, all locales
```

To serve another language during development, add `--configuration=en` or `--configuration=hu`.

The build writes one folder per language to `dist/frontend/browser`. Serve `ro` at the site root, `en` under `/en/` and `hu` under `/hu/`, with unknown paths falling back to each folder's `index.html`.

## Translations

Romanian is the source language. After changing any text:

```bash
npx ng extract-i18n
node scripts/apply-translations.js hu en
```

Translations live in `scripts/translations/{hu,en}.json`.

## Project structure

```
src/app/
├── core/       Loan engine (all calculations), shared state, services, settings
├── features/   calculator, repayment, offers, my-loan, about
├── layout/     Header, cookie consent
└── shared/     Formatting pipes, UI building blocks
src/locale/     Translation files (.xlf)
scripts/        Translation tooling
```

All calculations go through a single, well-tested loan engine, so every page agrees on the numbers.

## Contributing

Suggestions and issues are welcome.

## Author

[Hunor Kecseti](https://github.com/kecsetihunor)
