import { Route } from '@angular/router';
import { BranchComponent } from './branch.component';
import { BranchListComponent } from './list/list.component';
import { BranchDetailsComponent } from './details/details.component';

export const branchRoutes: Route[] = [
    {
        path: '',
        component: BranchComponent,
        children: [
            {
                path: '',
                pathMatch: 'full',
                component: BranchListComponent,
            },
            {
                path: 'details/:id',
                component: BranchDetailsComponent,
            },
            {
                path: 'details',
                component: BranchDetailsComponent,
            }
        ]
    }
];
