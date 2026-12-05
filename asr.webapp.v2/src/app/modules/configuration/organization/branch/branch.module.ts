import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatTabsModule } from '@angular/material/tabs';
import { MatMenuModule } from '@angular/material/menu';
import { FuseAlertModule } from '@fuse/components/alert';
import { FuseScrollbarModule } from '@fuse/directives/scrollbar/public-api';
import { SharedModule } from 'app/shared/shared.module';
import { branchRoutes } from './branch.routing';
import { BranchComponent } from './branch.component';
import { BranchListComponent } from './list/list.component';
import { BranchDetailsComponent } from './details/details.component';

@NgModule({
    declarations: [
        BranchComponent,
        BranchListComponent,
        BranchDetailsComponent,
    ],
    imports: [
        RouterModule.forChild(branchRoutes),
        MatButtonModule,
        MatFormFieldModule,
        MatIconModule,
        MatInputModule,
        MatProgressBarModule,
        MatSelectModule,
        MatTooltipModule,
        MatTabsModule,
        MatMenuModule,
        FuseAlertModule,
        FuseScrollbarModule,
        SharedModule,
    ]
})
export class BranchModule {
}
