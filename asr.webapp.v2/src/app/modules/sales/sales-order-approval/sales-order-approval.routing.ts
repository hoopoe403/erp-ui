import { Route } from '@angular/router';
import { SalesOrderApprovalComponent } from './sales-order-approval.component';
import { SalesOrderApprovalListComponent } from './list/list.component';
import { SalesOrderApprovalDetailsComponent } from './details/details.component';

export const salesOrderApprovalRoutes: Route[] = [
    {
        path: '',
        component: SalesOrderApprovalComponent,
        children: [
            { path: '', pathMatch: 'full', component: SalesOrderApprovalListComponent },
            { path: 'details/:id', component: SalesOrderApprovalDetailsComponent },
        ]
    }
];
