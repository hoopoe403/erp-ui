import { ChangeDetectorRef, Component, ElementRef, Input, ViewChild, ViewEncapsulation } from '@angular/core';
import { SerialNumber } from '../serial-number.types';

/**
 * Printable serial number labels: one per serial - product name and code, the serial no. as a Code 128 barcode (what scanners read)
 * and the quantity for a package. The labels are drawn off screen; print() copies them into a small window of their own and prints
 * it, so nothing of the page around them is printed.
 */
@Component({
    selector: 'serial-labels',
    template: `
        <div #labels class="serial-labels-offscreen">
            <div class="serial-label" *ngFor="let s of serials">
                <div class="serial-label-name">{{s.itemName}}</div>
                <div class="serial-label-code">{{s.itemCode}}<span *ngIf="s.variantSku"> · {{s.variantSku}}</span>
                    <span *ngIf="s.quantity && s.quantity !== 1"> · {{s.quantity | number:'1.0-3'}} {{s.unitName}}</span></div>
                <ngx-barcode [bc-value]="s.serialNo" [bc-format]="'CODE128'" [bc-element-type]="'svg'" [bc-display-value]="true"
                    [bc-height]="50" [bc-width]="1.6" [bc-font-size]="14" [bc-margin]="4"></ngx-barcode>
            </div>
        </div>`,
    styles: [`.serial-labels-offscreen { position: absolute; left: -10000px; top: 0; }`],
    encapsulation: ViewEncapsulation.None
})
export class SerialLabelsComponent {
    @Input() serials: SerialNumber[] = [];
    @ViewChild('labels', { static: true }) labels: ElementRef<HTMLElement>;

    constructor(private cdr: ChangeDetectorRef) {
    }

    /** Prints the given serials (or the bound ones). Returns false when the browser blocked the print window. */
    print(serials?: SerialNumber[]): boolean {
        if (serials) {
            this.serials = serials;
        }
        this.cdr.detectChanges();
        const win = window.open('', '_blank', 'width=800,height=600');
        if (!win) {
            return false;
        }
        win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Serial number labels</title><style>
            body { margin: 0; font-family: Arial, sans-serif; }
            .serial-label { width: 62mm; padding: 2mm 3mm; box-sizing: border-box; display: inline-block; vertical-align: top;
                text-align: center; border: 1px dashed #bbb; margin: 1mm; page-break-inside: avoid; }
            .serial-label-name { font-weight: bold; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .serial-label-code { font-size: 10px; color: #333; margin-bottom: 1mm; }
            svg { max-width: 100%; height: auto; }
            @media print { .serial-label { border: none; } }
            </style></head><body>${this.labels.nativeElement.innerHTML}</body></html>`);
        win.document.close();
        win.focus();
        setTimeout(() => {
            win.print();
            win.close();
        }, 300);
        return true;
    }
}
