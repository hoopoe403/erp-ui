import { Route } from '@angular/router';
import { CustomerComponent } from './customer.component';
import { CustomerListComponent } from './list/list.component';
import { CustomerDetailsComponent } from './details/details.component';

export const customerRoutes: Route[] = [
    {
        path: '',
        component: CustomerComponent,
        children: [
            { path: '', pathMatch: 'full', component: CustomerListComponent },
            { path: 'details', pathMatch: 'full', component: CustomerDetailsComponent },
            { path: 'details/:id', component: CustomerDetailsComponent },
        ]
    }
];
