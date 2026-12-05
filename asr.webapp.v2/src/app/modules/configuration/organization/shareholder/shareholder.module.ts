import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule } from '@angular/material/sort';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NgxPrintModule } from 'ngx-print';
import { FuseAlertModule } from '@fuse/components/alert';
import { FuseDrawerModule } from '@fuse/components/drawer';
import { FuseScrollbarModule } from '@fuse/directives/scrollbar/public-api';
import { SharedModule } from 'app/shared/shared.module';
import { shareholderRoutes } from './shareholder.routing';
import { ShareholderComponent } from './shareholder.component';
import { ShareholderListComponent } from './list/list.component';
import { ShareholderDetailsComponent } from './details/details.component';

@NgModule({
    declarations: [
        ShareholderComponent,
        ShareholderListComponent,
        ShareholderDetailsComponent,
    ],
    imports: [
        RouterModule.forChild(shareholderRoutes),
        MatButtonModule,
        MatFormFieldModule,
        MatIconModule,
        MatInputModule,
        MatMenuModule,
        MatPaginatorModule,
        MatProgressBarModule,
        MatSelectModule,
        MatSortModule,
        MatTabsModule,
        MatTooltipModule,
        NgxPrintModule,
        FuseAlertModule,
        FuseDrawerModule,
        FuseScrollbarModule,
        SharedModule,
    ]
})
export class ShareholderModule {
}
