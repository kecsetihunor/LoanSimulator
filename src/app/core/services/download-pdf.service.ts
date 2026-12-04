import { Injectable, inject, LOCALE_ID} from '@angular/core';
import pdfMake from 'pdfmake/build/pdfmake';
import { CurrencyService } from '@core/services/currency.service';
import { SchedulePdfDetails } from '@app/shared/models/loan.models';

@Injectable({
  providedIn: 'root'
})

export class DownloadPdfService {

  currencyService = inject(CurrencyService);
  appLocale = inject(LOCALE_ID) as string;

  async downloadPdf(details: SchedulePdfDetails): Promise<void> {
    const { schedule, scheduleType, amount, totalPeriod, insuranceRate, fixedRate, variableRate = null, fixedMonths = null } = details;

    // Lazy load fonts if not already loaded. Use dynamic import() (ES modules) so
    // bundlers don't replace it with a runtime require that fails in the browser.
    if (!(pdfMake as any).vfs) {
      const pdfFontsModule = await import('pdfmake/build/vfs_fonts');
      // vfs_fonts.js exports the vfs object (CommonJS). Depending on bundler
      // it may be the module default or the module itself. Normalize both.
      const vfs = (pdfFontsModule as any).default || (pdfFontsModule as any);
      (pdfMake as any).vfs = vfs;
    }

    const currency = this.currencyService.getSelectedCurrency();
    const timestamp = new Date().toISOString().split('T')[0];
    const filename = `${scheduleType}-schedule-${timestamp}.pdf`;
    // Prepare number formatter based on the application's LOCALE_ID so PDF
    // numbers match the app's language. Use non-breaking space for thousands.
    const numberFormatter = new Intl.NumberFormat(this.appLocale || 'ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const formatNumber = (n: number) => numberFormatter.format(n);

    // Prepare loan details
    const detailsContent: any[] = [];
    
    if (amount !== null) {
      detailsContent.push({
        columns: [
          {
            text: $localize`Suma creditului:`,
            width: '30%',
            bold: true
          },
          {
            // Format numbers using the app locale
            text: `${formatNumber(amount!)} ${currency.symbol}`,
            width: '70%'
          }
        ],
        margin: [0, 5]
      });
    }

    if (totalPeriod !== null) {
      detailsContent.push({
        columns: [
          { text: $localize`Perioada totală:`, width: '30%', bold: true },
          { text: `${totalPeriod} luni`, width: '70%' }
        ],
        margin: [0, 5]
      });
    }

    if (fixedRate !== null) {
      if (fixedMonths !== null && variableRate !== null) {
        detailsContent.push({
          columns: [
            { text: $localize`Dobândă fixă:`, width: '30%', bold: true },
            { text: $localize`${fixedRate}% (primele ${fixedMonths} luni)`, width: '70%' }
          ],
          margin: [0, 5]
        });
        detailsContent.push({
          columns: [
            { text: $localize`Dobândă variabilă:`, width: '30%', bold: true },
            { text: $localize`${variableRate}% (restul de ${totalPeriod! - fixedMonths!} luni)`, width: '70%' }
          ],
          margin: [0, 5]
        });
      } else {
        detailsContent.push({
          columns: [
            { text: $localize`Dobândă:`, width: '30%', bold: true },
            { text: `${fixedRate}%`, width: '70%' }
          ],
          margin: [0, 5]
        });
      }
    }

    if (insuranceRate !== null) {
      detailsContent.push({
        columns: [
          { text: $localize`Asigurare de viață:`, width: '30%', bold: true },
          { text: `${insuranceRate}%`, width: '70%' }
        ],
        margin: [0, 5]
      });
    }

    detailsContent.push({
      columns: [
        { text: $localize`Tip rată:`, width: '30%', bold: true },
        {
          text: scheduleType === 'annuity'
            ? $localize`Rate egale`
            : $localize`Rate descrescătoare`,
          width: '70%'
        }
      ],
      margin: [0, 5]
    });

    // Prepare table headers and body
    const tableHeaders = insuranceRate !== null
      ? [
        $localize`Lună`,
        $localize`Plată`,
        $localize`Principal`,
        $localize`Dobândă`,
        $localize`Asigurare`,
        $localize`Sold rămas`
      ]
      : [
        $localize`Lună`,
        $localize`Plată`,
        $localize`Principal`,
        $localize`Dobândă`,
        $localize`Sold rămas`
      ];

    const tableBody = schedule.map(row => {
      const rowData = [
        row.month.toString(),
        formatNumber(row.payment),
        formatNumber(row.principal),
        formatNumber(row.interest)
      ];
      
      if (insuranceRate !== null) {
        rowData.push(formatNumber(row.insurance!));
      }
      
      rowData.push(formatNumber(row.remainingBalance));
      return rowData;
    });

    const docDefinition: any = {
      content: [
        {
          text: $localize`Detalii credit`,
          fontSize: 16,
          bold: true,
          color: '#6e6496',
          margin: [0, 0, 0, 10]
        },
        ...detailsContent,
        {
          text: $localize`Scadențar credit`,
          fontSize: 16,
          bold: true,
          color: '#6e6496',
          margin: [0, 20, 0, 10]
        },
        {
          table: {
            headerRows: 1,
            widths: insuranceRate !== null ? ['8%', '15%', '15%', '15%', '15%', '17%'] : ['10%', '18%', '18%', '18%', '18%'],
            body: [tableHeaders, ...tableBody]
          },
          layout: {
            fillColor: (rowIndex: number) => {
              if (rowIndex === 0) return '#9370db'; // Header color
              return rowIndex % 2 === 0 ? '#f9f9f9' : '#ffffff';
            },
            hLineColor: () => '#ddd',
            vLineColor: () => '#ddd'
          },
          margin: [0, 0, 0, 20]
        }
      ],
      defaultStyle: {
        font: 'Roboto'
      },
      styles: {
        tableHeader: {
          bold: true,
          color: 'white',
          alignment: 'center'
        }
      }
    };

    pdfMake.createPdf(docDefinition).download(filename);
  }
}
