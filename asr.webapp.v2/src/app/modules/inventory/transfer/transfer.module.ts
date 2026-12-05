import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule } from '@angular/material/menu';
import { FuseAlertModule } from '@fuse/components/alert';
import { FuseDrawerModule } from '@fuse/components/drawer';
import { FuseScrollbarModule } from '@fuse/directives/scrollbar/public-api';
import { SharedModule } from 'app/shared/shared.module';
import { LineSerialsModule } from 'app/modules/inventory/serial-number/line-serials/line-serials.module';
import { TransferRoutes } from './transfer.routing';
import { TransferComponent } from './transfer.component';
import { TransferListComponent } from './list/list.component';
import { TransferDetailsComponent } from './details/details.component';

@NgModule({
    declarations: [
        TransferComponent,
        TransferListComponent,
        TransferDetailsComponent,
    ],
    imports: [
        RouterModule.forChild(TransferRoutes),
        MatButtonModule,
        MatFormFieldModule,
        MatIconModule,
        MatInputModule,
        MatProgressBarModule,
        MatSelectModule,
        MatTooltipModule,
        MatMenuModule,
        FuseAlertModule,
        FuseDrawerModule,
        FuseScrollbarModule,
        SharedModule,
        LineSerialsModule,
    ]
})
export class TransferModule {
}
