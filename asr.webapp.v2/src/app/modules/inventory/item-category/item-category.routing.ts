import { Route } from '@angular/router';
import { ItemCategoryComponent } from './item-category.component';
import { ItemCategoryListComponent } from './list/list.component';
import { ItemCategoryTreeComponent } from './tree/tree.component';

export const ItemCategoryRoutes: Route[] = [
    {
        path: '',
        component: ItemCategoryComponent,
        children: [
            {
                path: '',
                pathMatch: 'full',
                component: ItemCategoryListComponent,
            },
            {
                path: 'tree',
                pathMatch: 'full',
                component: ItemCategoryTreeComponent,
            },
            {
                path: 'tree/:id',
                component: ItemCategoryTreeComponent,
            }
        ]
    }
];
