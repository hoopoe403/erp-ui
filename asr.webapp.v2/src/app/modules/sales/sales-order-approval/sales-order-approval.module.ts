import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { FuseAlertModule } from '@fuse/components/alert';
import { FuseDrawerModule } from '@fuse/components/drawer';
import { FuseScrollbarModule } from '@fuse/directives/scrollbar/public-api';
import { SharedModule } from 'app/shared/shared.module';
import { salesOrderApprovalRoutes } from './sales-order-approval.routing';
import { SalesOrderApprovalComponent } from './sales-order-approval.component';
import { SalesOrderApprovalListComponent } from './list/list.component';
import { SalesOrderApprovalDetailsComponent } from './details/details.component';

/** The sales manager's screen: the orders waiting for a decision, and the decisions (same API as the agent's Sales Orders). */
@NgModule({
    declarations: [
        SalesOrderApprovalComponent,
        SalesOrderApprovalListComponent,
        SalesOrderApprovalDetailsComponent,
    ],
    imports: [
        RouterModule.forChild(salesOrderApprovalRoutes),
        MatButtonModule,
        MatFormFieldModule,
        MatIconModule,
        MatInputModule,
        MatPaginatorModule,
        MatProgressBarModule,
        MatSelectModule,
        MatTooltipModule,
        FuseAlertModule,
        FuseDrawerModule,
        FuseScrollbarModule,
        SharedModule,
    ]
})
export class SalesOrderApprovalModule {
}
