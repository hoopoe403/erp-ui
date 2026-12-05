import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { MatSortModule } from '@angular/material/sort';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';
import { FuseAlertModule } from '@fuse/components/alert';
import { FuseConfirmationModule } from '@fuse/services/confirmation';
import { FuseDrawerModule } from '@fuse/components/drawer';
import { FuseScrollbarModule } from '@fuse/directives/scrollbar/public-api';
import { NgxMatSelectSearchModule } from 'ngx-mat-select-search';
import { NgxPrintModule } from 'ngx-print';
import { SharedModule } from 'app/shared/shared.module';
import { LookupSelectModule } from 'app/modules/financial/shared/lookup-select/lookup-select.module';
import { UnitPropertiesDialogModule } from 'app/modules/configuration/shared/unit-properties-dialog/unit-properties-dialog.module';
import { ItemRoutes } from './item.routing';
import { ItemComponent } from './item.component';
import { ItemListComponent } from './list/list.component';
import { ItemDetailsComponent } from './details/details.component';
import { ItemVariantDialogComponent } from './variant-dialog/variant-dialog.component';

@NgModule({
    declarations: [
        ItemComponent,
        ItemListComponent,
        ItemDetailsComponent,
        ItemVariantDialogComponent
    ],
    imports: [
        RouterModule.forChild(ItemRoutes),
        NgxPrintModule,
        NgxMatSelectSearchModule,
        MatButtonModule,
        MatDialogModule,
        MatFormFieldModule,
        MatIconModule,
        MatInputModule,
        MatMenuModule,
        MatPaginatorModule,
        MatProgressBarModule,
        MatProgressSpinnerModule,
        MatSelectModule,
        MatSnackBarModule,
        MatSortModule,
        MatTabsModule,
        MatTooltipModule,
        FuseAlertModule,
        FuseConfirmationModule,
        FuseDrawerModule,
        FuseScrollbarModule,
        LookupSelectModule,
        UnitPropertiesDialogModule,
        SharedModule
    ]
})
export class ItemModule {
}
