import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NgxBarcodeModule } from 'ngx-barcode';
import { FuseDrawerModule } from '@fuse/components/drawer';
import { FuseScrollbarModule } from '@fuse/directives/scrollbar/public-api';
import { SharedModule } from 'app/shared/shared.module';
import { SerialNumberComponent } from './serial-number.component';
import { SerialLabelsModule } from './labels/serial-labels.module';

@NgModule({
    declarations: [
        SerialNumberComponent,
    ],
    imports: [
        RouterModule.forChild([{ path: '', component: SerialNumberComponent }]),
        MatButtonModule,
        MatCheckboxModule,
        MatFormFieldModule,
        MatIconModule,
        MatInputModule,
        MatPaginatorModule,
        MatProgressBarModule,
        MatSelectModule,
        MatSortModule,
        MatTooltipModule,
        NgxBarcodeModule,
        FuseDrawerModule,
        FuseScrollbarModule,
        SharedModule,
        SerialLabelsModule,
    ]
})
export class SerialNumberModule {
}
