import { Route } from '@angular/router';
import { ProductionOrderComponent } from './production-order.component';
import { ProductionOrderListComponent } from './list/list.component';
import { ProductionOrderDetailsComponent } from './details/details.component';

export const productionOrderRoutes: Route[] = [
    {
        path: '',
        component: ProductionOrderComponent,
        children: [
            { path: '', pathMatch: 'full', component: ProductionOrderListComponent },
            { path: 'details', pathMatch: 'full', component: ProductionOrderDetailsComponent },
            { path: 'details/:id', component: ProductionOrderDetailsComponent },
        ]
    }
];
