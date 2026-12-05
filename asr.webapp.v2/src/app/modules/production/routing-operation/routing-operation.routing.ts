import { Route } from '@angular/router';
import { RoutingOperationComponent } from './routing-operation.component';
import { RoutingOperationDetailsComponent } from './details/details.component';
import { RoutingOperationListComponent } from './list/list.component';

export const RoutingOperationRoutes: Route[] = [
    {
        path: '',
        component: RoutingOperationComponent,
        children: [
            {
                path: '',
                pathMatch: 'full',
                component: RoutingOperationListComponent,
            },
            {
                path: 'details',
                pathMatch: 'full',
                component: RoutingOperationDetailsComponent,
            },
            {
                path: 'details/:id',
                component: RoutingOperationDetailsComponent,
            }
        ]
    }
];
