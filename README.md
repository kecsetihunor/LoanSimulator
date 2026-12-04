# 💰 Loan Simulator

**A modern Angular application for calculating and comparing loan payments with beautiful dark theme UI.**

> Built for learning Angular development, internationalization, and professional UI/UX design.

---

## 📋 Table of Contents

- [Purpose](#-purpose)
- [Features](#-features)
- [Screenshots](#-screenshots)
- [Tech Stack](#-tech-stack)
- [Getting Started](#-getting-started)
- [Project Structure](#-project-structure)
- [Learning Outcomes](#-learning-outcomes)
- [Roadmap](#-roadmap)
- [License](#-license)

---

## 🎯 Purpose

This project was created to learn and demonstrate:

- **Angular 22** standalone components, signals and zoneless change detection
- **Clean, accessible UI** following the [shadcn/ui](https://ui.shadcn.com/) design language, in light and dark mode
- **Internationalization (i18n)** with multiple languages
- **Component architecture** and separation of concerns
- **Real-time calculations** backed by a single, well-tested loan engine

---

## ✨ Features

### 💳 Loan Calculator
- Monthly payment with a **fixed rate**, or **fixed then variable** (like most Romanian mortgages)
- **Equal** (annuity) and **decreasing** (linear) payments side by side, with the cheaper one highlighted
- Total interest, total to pay and **estimated APR (DAE)**
- Optional **life insurance** as a monthly percentage of the remaining balance

### 💸 Early Repayment
- Pay extra after any month and compare: **shorter term** or **lower monthly payment**
- Savings, before/after comparison and both schedules

### 📊 Repayment Schedules
- Monthly or yearly view, with rate changes and extra payments marked
- **PDF export**

### 🎨 UI
- shadcn/ui-style components, Geist fonts, **light / dark / system** theme
- Responsive layout with a slide-in menu on phones
- Language, currency and theme menus in the header

### 🌐 Multi-language Support
- Romanian (default) and English, each as its own build
- The language menu keeps you on the same page

---

## 📸 Screenshots

*Add screenshots of your app here*

---

## 🛠️ Tech Stack

| Technology | Purpose |
|:-----------|:--------|
| **Angular 22** | Frontend framework (standalone, signals, zoneless) |
| **TypeScript** | Programming language |
| **Tailwind CSS 4** | Styling, with shadcn/ui design tokens |
| **Angular CDK** | Accessible menus and focus trapping |
| **Lucide** | Icons |
| **Geist / Geist Mono** | Fonts |
| **pdfmake** | PDF export (loaded on demand) |
| **@angular/localize** | Internationalization |
| **Vitest** | Unit tests |

---

## 🚀 Getting Started

### Prerequisites

node ^22.22.3 or ^24.15
npm >= 10.x

### Installation

1. **Clone the repository**

git clone https://github.com/kecsetihunor/LoanSimulator.git
cd LoanSimulator


2. **Install dependencies**

npm install


3. **Run development server** (Romanian; add `--configuration=en` for English)

npm start


4. **Open in browser**

http://localhost:4200


### Tests

npm test


### Build for Production

Build with all locales
npm run build

The output is in `dist/frontend/browser`: deploy the `ro` folder at the site root and the `en` folder under `/en/`, with unknown paths falling back to each folder's `index.html`.

**Romanian:** `https://your-site/`  
**English:** `https://your-site/en/`

---

## 📁 Project Structure

src/
├── app/
│ ├── core/
│ │ ├── loan/ # Loan engine (all calculations) and shared loan state
│ │ ├── services/ # Cookies, currency, PDF export
│ │ └── settings/ # Theme and language
│ ├── features/
│ │ ├── calculator/ # Calculator page and the shared loan form
│ │ ├── repayment/ # Early repayment page
│ │ └── about/ # About page
│ ├── layout/ # Header and cookie consent
│ ├── shared/ # Formatting pipes and UI building blocks
│ ├── app.component.ts # Root component
│ ├── app.config.ts # App configuration
│ └── app.routes.ts # Routing configuration
├── locale/
│ └── messages.en.xlf # English translations
├── styles.css # Tailwind setup and theme tokens
└── index.html


---

## 📚 Learning Outcomes

This project demonstrates:

- ✅ **Standalone components** (no NgModule)
- ✅ **Signals** for state and two-way binding
- ✅ **Service-based architecture** for business logic
- ✅ **Angular routing** and lazy loading
- ✅ **i18n workflow** with extraction and compilation
- ✅ **Custom theming** with CSS variables
- ✅ **Responsive design** principles

---

## 🗺️ Roadmap

Future features planned:

- [x] **Advanced Calculator** - Fixed + variable interest rates
- [ ] **Loan Comparison** - Compare multiple loan scenarios
- [ ] **Charts & Graphs** - Visual payment breakdowns
- [x] **PDF Export** - Download amortization schedules
- [x] **Currency Support** - Multiple currencies (EUR, RON, USD)
- [x] **Save Calculations** - Cookie persistence, with consent

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## 🤝 Contributing

This is a learning project, but suggestions are welcome! Feel free to:

- Open an issue for bugs or feature requests
- Submit a pull request with improvements
- Share feedback on code structure

---

## 👨‍💻 Author

**Hunor Kecseti**

- GitHub: [@kecsetihunor](https://github.com/kecsetihunor)

---

**⭐ If you found this helpful, please give it a star!**
