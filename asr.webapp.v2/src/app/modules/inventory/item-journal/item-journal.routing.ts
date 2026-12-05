import { Route } from '@angular/router';
import { ItemJournalComponent } from './item-journal.component';
import { ItemJournalListComponent } from './list/list.component';
import { ItemJournalDetailsComponent } from './details/details.component';

export const itemJournalRoutes: Route[] = [
    {
        path: '',
        component: ItemJournalComponent,
        children: [
            { path: '', pathMatch: 'full', component: ItemJournalListComponent },
            { path: 'details', pathMatch: 'full', component: ItemJournalDetailsComponent },
            { path: 'details/:id', component: ItemJournalDetailsComponent },
        ]
    }
];
