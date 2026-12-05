import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import { FuseAlertModule } from '@fuse/components/alert';
import { FuseDrawerModule } from '@fuse/components/drawer';
import { FuseScrollbarModule } from '@fuse/directives/scrollbar/public-api';
import { SharedModule } from 'app/shared/shared.module';
import { SerialLabelsModule } from 'app/modules/inventory/serial-number/labels/serial-labels.module';
import { productionOrderRoutes } from './production-order.routing';
import { ProductionOrderComponent } from './production-order.component';
import { ProductionOrderListComponent } from './list/list.component';
import { ProductionOrderDetailsComponent } from './details/details.component';

@NgModule({
    declarations: [
        ProductionOrderComponent,
        ProductionOrderListComponent,
        ProductionOrderDetailsComponent,
    ],
    imports: [
        RouterModule.forChild(productionOrderRoutes),
        MatAutocompleteModule,
        MatButtonModule,
        MatFormFieldModule,
        MatIconModule,
        MatInputModule,
        MatMenuModule,
        MatPaginatorModule,
        MatProgressBarModule,
        MatSelectModule,
        MatSortModule,
        MatTooltipModule,
        FuseAlertModule,
        FuseDrawerModule,
        FuseScrollbarModule,
        SharedModule,
        SerialLabelsModule,
    ]
})
export class ProductionOrderModule {
}
