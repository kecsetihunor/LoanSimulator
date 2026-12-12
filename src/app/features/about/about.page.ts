import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideBookOpen, LucideCalculator, LucideFileDown, LucideInfo, LucideLanguages, LucideLink, LucidePiggyBank, LucideScale,
  LucideShieldCheck, LucideSunMoon, LucideTriangleAlert, LucideTrendingDown
} from '@lucide/angular';
import { PageHeaderComponent } from '@app/shared/ui/page-header.component';

/** What the app does, how the numbers are calculated, where they can differ from a bank's, and what happens to the data. */
@Component({
  selector: 'app-about-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, PageHeaderComponent, LucideBookOpen, LucideCalculator, LucideFileDown, LucideInfo, LucideLanguages, LucideLink,
    LucidePiggyBank, LucideScale, LucideShieldCheck, LucideSunMoon, LucideTriangleAlert, LucideTrendingDown
  ],
  styles: `
    h3 { font-weight: 600; color: var(--color-foreground); }
  `,
  template: `
    <app-page-header
      i18n-title="@@about.title" title="Despre aplicație"
      i18n-description="@@about.description"
      description="Calculator de credit te ajută să înțelegi cât te costă un credit și cum îl poți plăti mai ieftin. Totul se calculează în browser; nu trimitem datele tale nicăieri." />

    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <a routerLink="/calculator" class="card gap-3 transition-colors hover:bg-accent/50">
        <div class="card-header">
          <svg lucideCalculator class="size-5 text-muted-foreground"></svg>
          <h2 class="card-title" i18n="@@about.calculatorTitle">Calculator de credit</h2>
        </div>
        <p class="card-content text-sm text-muted-foreground" i18n="@@about.calculatorText">Rata lunară, dobânda totală și DAE estimată, cu rate egale și descrescătoare puse față în față.</p>
      </a>
      <a routerLink="/repayment" class="card gap-3 transition-colors hover:bg-accent/50">
        <div class="card-header">
          <svg lucidePiggyBank class="size-5 text-muted-foreground"></svg>
          <h2 class="card-title" i18n="@@about.repaymentTitle">Rambursare anticipată</h2>
        </div>
        <p class="card-content text-sm text-muted-foreground" i18n="@@about.repaymentText">Plătește în plus în orice lună și compară: perioadă mai scurtă sau rată mai mică.</p>
      </a>
      <a routerLink="/offers" class="card gap-3 transition-colors hover:bg-accent/50">
        <div class="card-header">
          <svg lucideScale class="size-5 text-muted-foreground"></svg>
          <h2 class="card-title" i18n="@@about.offersTitle">Compară oferte</h2>
        </div>
        <p class="card-content text-sm text-muted-foreground" i18n="@@about.offersText">Până la patru oferte de la bănci diferite, cu comisioane, și cea mai ieftină în funcție de cât timp păstrezi creditul.</p>
      </a>
      <div class="card gap-3">
        <div class="card-header">
          <svg lucideTrendingDown class="size-5 text-muted-foreground"></svg>
          <h2 class="card-title" i18n="@@about.variableTitle">Dobândă fixă, apoi variabilă</h2>
        </div>
        <p class="card-content text-sm text-muted-foreground" i18n="@@about.variableText">Ca la creditele ipotecare din România: rata se recalculează pe soldul rămas când se schimbă dobânda.</p>
      </div>
      <div class="card gap-3">
        <div class="card-header">
          <svg lucideFileDown class="size-5 text-muted-foreground"></svg>
          <h2 class="card-title" i18n="@@about.pdfTitle">Scadențar, PDF și Excel</h2>
        </div>
        <p class="card-content text-sm text-muted-foreground" i18n="@@about.pdfText">Vezi fiecare lună sau totalurile pe an și descarcă scadențarul sau comparația ofertelor ca PDF sau ca fișier Excel, cu cifrele gata de calcul.</p>
      </div>
      <div class="card gap-3">
        <div class="card-header">
          <svg lucideLink class="size-5 text-muted-foreground"></svg>
          <h2 class="card-title" i18n="@@about.shareTitle">Link de partajare</h2>
        </div>
        <p class="card-content text-sm text-muted-foreground" i18n="@@about.shareText">Copiază un link cu valorile introduse și trimite-l cuiva: se deschide exact același calcul.</p>
      </div>
      <div class="card gap-3">
        <div class="card-header">
          <svg lucideLanguages class="size-5 text-muted-foreground"></svg>
          <h2 class="card-title" i18n="@@about.languagesTitle">Trei limbi, cinci monede</h2>
        </div>
        <p class="card-content text-sm text-muted-foreground" i18n="@@about.languagesText">Română, maghiară și engleză; lei, euro, forinți, dolari sau lire. Schimbă din meniu oricând; datele introduse rămân.</p>
      </div>
      <div class="card gap-3">
        <div class="card-header">
          <svg lucideSunMoon class="size-5 text-muted-foreground"></svg>
          <h2 class="card-title" i18n="@@about.themeTitle">Temă luminoasă sau întunecată</h2>
        </div>
        <p class="card-content text-sm text-muted-foreground" i18n="@@about.themeText">Urmează automat setarea sistemului sau alege tu tema.</p>
      </div>
    </div>

    <div class="mt-10 grid max-w-3xl gap-10 text-sm leading-relaxed text-muted-foreground">
      <section class="grid gap-3" aria-labelledby="method">
        <h2 id="method" class="flex items-center gap-2 text-lg font-semibold text-foreground">
          <svg lucideCalculator class="size-5"></svg>
          <span i18n="@@about.methodTitle">Cum calculăm</span>
        </h2>
        <h3 i18n="@@about.annuityTitle">Rate egale (anuități)</h3>
        <p i18n="@@about.methodAnnuity">Rata (fără asigurare) se calculează cu formula anuității pe soldul și lunile rămase. La început plătești mai multă dobândă și mai puțin principal; spre final, invers. Rata se recalculează doar când se schimbă dobânda sau când alegi o rată mai mică după o rambursare.</p>
        <h3 i18n="@@about.linearTitle">Rate descrescătoare</h3>
        <p i18n="@@about.methodLinear">Plătești aceeași parte din principal în fiecare lună, iar dobânda se calculează pe soldul rămas. Prima rată este mai mare decât la rate egale, dar dobânda totală este mai mică.</p>
        <h3 i18n="@@about.interestTitle">Dobânda lunară</h3>
        <p i18n="@@about.methodInterest">Dobânda unei luni este soldul rămas înmulțit cu dobânda anuală împărțită la 12.</p>
        <h3 i18n="@@about.variableMethodTitle">Dobânda variabilă</h3>
        <p i18n="@@about.methodVariable">După perioada fixă, rata se recalculează pe soldul rămas și pe lunile rămase, cu dobânda variabilă pe care o introduci. În România, dobânda variabilă este de obicei IRCC plus marja băncii; IRCC se actualizează trimestrial, așa că trateaz-o ca pe un scenariu, nu ca pe o certitudine.</p>
        <h3 i18n="@@about.insuranceTitle">Asigurarea</h3>
        <p i18n="@@about.methodInsurance">Asigurarea de viață este un procent lunar din soldul rămas, deci scade odată cu soldul. Unele bănci o calculează din suma inițială sau ca primă fixă; verifică oferta.</p>
        <h3 i18n="@@about.aprTitle">DAE estimată</h3>
        <p i18n="@@about.methodApr">Dobânda anuală efectivă rezultă din toate plățile, la fel ca DAE din contract: în calculator include dobânda și asigurarea, iar la compararea ofertelor și comisioanele introduse. DAE din oferta băncii poate include și alte costuri, de exemplu evaluarea imobilului.</p>
        <h3 i18n="@@about.offersMethodTitle">Compararea ofertelor</h3>
        <p i18n="@@about.methodOffers">Costul unei oferte este ce plătești peste suma împrumutată: dobândă, asigurare și comisioane. Dacă vinzi casa sau refinanțezi după câțiva ani, contează costul până atunci, plus comisionul de rambursare anticipată pe soldul rămas; de aceea poți alege perioada pentru care compari.</p>
      </section>

      <section class="grid gap-3" aria-labelledby="repayment">
        <h2 id="repayment" class="flex items-center gap-2 text-lg font-semibold text-foreground">
          <svg lucidePiggyBank class="size-5"></svg>
          <span i18n="@@about.repaymentLawTitle">Despre rambursarea anticipată</span>
        </h2>
        <p i18n="@@about.repaymentEffects">După o rambursare anticipată poți alege între o perioadă mai scurtă cu aceeași rată, care de obicei economisește mai multă dobândă, și o rată mai mică până la aceeași dată. Dacă perioada s-a scurtat și apoi se schimbă dobânda, noua rată se calculează pe perioada scurtată. La ratele descrescătoare dispar lunile acoperite integral de plată, iar suma rămasă se împarte pe lunile care rămân, ca la bancă.</p>
        <p i18n="@@about.repaymentFee">Comisionul de rambursare anticipată este limitat prin lege. În general, la dobânda variabilă banca nu poate cere comision, iar la dobânda fixă comisionul este de cel mult 1% din suma rambursată, sau 0,5% dacă până la final mai rămâne cel mult un an. Condițiile exacte sunt în contractul tău.</p>
      </section>

      <section class="grid gap-3" aria-labelledby="differences">
        <h2 id="differences" class="flex items-center gap-2 text-lg font-semibold text-foreground">
          <svg lucideInfo class="size-5"></svg>
          <span i18n="@@about.differencesTitle">De ce poate diferi scadențarul băncii</span>
        </h2>
        <ul class="grid list-disc gap-2 pl-5">
          <li i18n="@@about.differenceDays">Multe bănci calculează dobânda pe zile (zile efective/360). Pentru 250.000 lei pe 25 de ani la 5,5%, rata iese cu aproximativ 12 lei mai mare, iar dobânda totală cu aproximativ 1,7% mai mare. Dobânda lunară variază și ea: o lună de 31 de zile costă mai mult decât februarie.</li>
          <li i18n="@@about.differenceRounding">Banca rotunjește fiecare rată la bani; aplicația nu, așa că totalurile pot diferi cu câțiva bani.</li>
          <li i18n="@@about.differenceDates">Data primei rate și a tragerii creditului pot face ca prima lună să aibă mai multe sau mai puține zile de dobândă.</li>
          <li i18n="@@about.differenceExtras">Calculatorul nu include comisioane (analiză, administrare cont, evaluare), perioade de grație sau modificări ale IRCC după perioada fixă.</li>
        </ul>
      </section>

      <section class="grid gap-3" aria-labelledby="privacy">
        <h2 id="privacy" class="flex items-center gap-2 text-lg font-semibold text-foreground">
          <svg lucideShieldCheck class="size-5"></svg>
          <span i18n="@@about.privacyTitle">Datele tale</span>
        </h2>
        <ul class="grid list-disc gap-2 pl-5">
          <li i18n="@@about.privacyLocal">Toate calculele se fac în browserul tău. Nu există cont, server de calcul sau statistici de vizitare.</li>
          <li i18n="@@about.privacySaved">Doar dacă accepți cookie-urile, ultimul credit și ofertele introduse se păstrează în acest browser, ca să le regăsești data viitoare. Le poți șterge din setările browserului.</li>
          <li i18n="@@about.privacyLink">Linkul de partajare conține valorile introduse. Oricine are linkul le poate vedea, așa că trimite-l doar cui vrei.</li>
        </ul>
      </section>

      <section class="grid gap-3" aria-labelledby="glossary">
        <h2 id="glossary" class="flex items-center gap-2 text-lg font-semibold text-foreground">
          <svg lucideBookOpen class="size-5"></svg>
          <span i18n="@@about.glossaryTitle">Termeni utili</span>
        </h2>
        <dl class="grid gap-3 sm:grid-cols-[10rem_1fr] sm:gap-x-6">
          <dt class="font-medium text-foreground" i18n="@@about.termBalance">Sold</dt>
          <dd i18n="@@about.termBalanceText">Partea din credit pe care încă o datorezi; dobânda se calculează pe ea.</dd>
          <dt class="font-medium text-foreground" i18n="@@about.termPrincipal">Principal</dt>
          <dd i18n="@@about.termPrincipalText">Partea din rată care scade soldul. Restul ratei este dobândă și, eventual, asigurare.</dd>
          <dt class="font-medium text-foreground" i18n="@@about.termSchedule">Scadențar</dt>
          <dd i18n="@@about.termScheduleText">Tabelul cu fiecare rată: data, principalul, dobânda și soldul rămas.</dd>
          <dt class="font-medium text-foreground" i18n="@@about.termApr">DAE</dt>
          <dd i18n="@@about.termAprText">Dobânda anuală efectivă: costul total al creditului exprimat ca procent pe an. Bun pentru a compara oferte.</dd>
          <dt class="font-medium text-foreground" i18n="@@about.termIrcc">IRCC</dt>
          <dd i18n="@@about.termIrccText">Indicele de referință pentru creditele consumatorilor, publicat de BNR. Dobânda variabilă este IRCC plus marja băncii.</dd>
          <dt class="font-medium text-foreground" i18n="@@about.termMargin">Marja</dt>
          <dd i18n="@@about.termMarginText">Partea fixă a dobânzii variabile, stabilită de bancă în contract.</dd>
          <dt class="font-medium text-foreground" i18n="@@about.termFees">Comisioane</dt>
          <dd i18n="@@about.termFeesText">Costuri pe lângă dobândă: de analiză sau acordare, plătite o dată, și de administrare, plătite lunar.</dd>
        </dl>
      </section>

      <p class="flex gap-3 rounded-lg border bg-muted/50 px-4 py-3 text-foreground">
        <svg lucideTriangleAlert class="mt-0.5 size-4 shrink-0 text-brand-text"></svg>
        <span i18n="@@about.disclaimer">Rezultatele sunt orientative și nu sunt o ofertă sau un sfat financiar. Pentru cifrele exacte, cere băncii scadențarul și formularul de informații precontractuale.</span>
      </p>
    </div>
  `
})
export class AboutPage {}
