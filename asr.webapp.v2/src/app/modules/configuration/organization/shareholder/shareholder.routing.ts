import { Route } from '@angular/router';
import { ShareholderComponent } from './shareholder.component';
import { ShareholderListComponent } from './list/list.component';
import { ShareholderDetailsComponent } from './details/details.component';

export const shareholderRoutes: Route[] = [
    {
        path: '',
        component: ShareholderComponent,
        children: [
            {
                path: '',
                pathMatch: 'full',
                component: ShareholderListComponent,
            },
            {
                path: 'details/:id',
                component: ShareholderDetailsComponent,
            },
            {
                path: 'details',
                component: ShareholderDetailsComponent,
            }
        ]
    }
];
