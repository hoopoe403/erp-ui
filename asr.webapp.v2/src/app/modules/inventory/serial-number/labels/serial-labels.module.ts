import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NgxBarcodeModule } from 'ngx-barcode';
import { SerialLabelsComponent } from './serial-labels.component';

/** Serial number labels - used by the Serial Numbers screen and by production orders (print what an order made). */
@NgModule({
    declarations: [SerialLabelsComponent],
    imports: [CommonModule, NgxBarcodeModule],
    exports: [SerialLabelsComponent]
})
export class SerialLabelsModule {
}
