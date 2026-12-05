import { Route } from '@angular/router';
import { ItemComponent } from './item.component';
import { ItemDetailsComponent } from './details/details.component';
import { ItemListComponent } from './list/list.component';

export const ItemRoutes: Route[] = [
    {
        path: '',
        component: ItemComponent,
        children: [
            {
                path: '',
                pathMatch: 'full',
                component: ItemListComponent,
            },
            {
                path: 'details',
                pathMatch: 'full',
                component: ItemDetailsComponent,
            },
            {
                path: 'details/:id',
                component: ItemDetailsComponent,
            }
        ]
    }
];
