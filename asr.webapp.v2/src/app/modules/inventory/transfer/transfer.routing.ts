import { Route } from '@angular/router';
import { TransferComponent } from './transfer.component';
import { TransferListComponent } from './list/list.component';
import { TransferDetailsComponent } from './details/details.component';

export const TransferRoutes: Route[] = [
    {
        path: '',
        component: TransferComponent,
        children: [
            { path: '', pathMatch: 'full', component: TransferListComponent },
            { path: 'details', pathMatch: 'full', component: TransferDetailsComponent },
            { path: 'details/:id', component: TransferDetailsComponent },
        ]
    }
];
