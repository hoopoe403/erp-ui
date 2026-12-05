import { NgModule } from '@angular/core';
import { RouterModule, Route } from '@angular/router';
import { Component, ChangeDetectionStrategy, ViewEncapsulation } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { FuseAlertModule } from '@fuse/components/alert';
import { FuseScrollbarModule } from '@fuse/directives/scrollbar/public-api';
import { SharedModule } from 'app/shared/shared.module';
import { SalesAgentListComponent } from './list/list.component';
import { SalesAgentDetailsComponent } from './details/details.component';

@Component({
    selector: 'sales-agent',
    template: '<router-outlet></router-outlet>',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class SalesAgentComponent {
}

const salesAgentRoutes: Route[] = [
    {
        path: '',
        component: SalesAgentComponent,
        children: [
            { path: '', pathMatch: 'full', component: SalesAgentListComponent },
            { path: 'details', pathMatch: 'full', component: SalesAgentDetailsComponent },
            { path: 'details/:id', component: SalesAgentDetailsComponent },
        ]
    }
];

/** Sales agents' maximum discount - above it, the sales manager is warned on approval. */
@NgModule({
    declarations: [
        SalesAgentComponent,
        SalesAgentListComponent,
        SalesAgentDetailsComponent,
    ],
    imports: [
        RouterModule.forChild(salesAgentRoutes),
        MatButtonModule,
        MatFormFieldModule,
        MatIconModule,
        MatInputModule,
        MatProgressBarModule,
        MatSelectModule,
        FuseAlertModule,
        FuseScrollbarModule,
        SharedModule,
    ]
})
export class SalesAgentModule {
}
