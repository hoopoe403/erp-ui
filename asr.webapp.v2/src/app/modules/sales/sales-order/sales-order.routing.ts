import { Route } from '@angular/router';
import { SalesOrderComponent } from './sales-order.component';
import { SalesOrderListComponent } from './list/list.component';
import { SalesOrderDetailsComponent } from './details/details.component';

export const salesOrderRoutes: Route[] = [
    {
        path: '',
        component: SalesOrderComponent,
        children: [
            { path: '', pathMatch: 'full', component: SalesOrderListComponent },
            { path: 'details', pathMatch: 'full', component: SalesOrderDetailsComponent },
            { path: 'details/:id', component: SalesOrderDetailsComponent },
        ]
    }
];
