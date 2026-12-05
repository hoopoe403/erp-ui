import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { DragDropModule } from '@angular/cdk/drag-drop';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { MatSortModule } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import { FuseAlertModule } from '@fuse/components/alert';
import { FuseDrawerModule } from '@fuse/components/drawer';
import { FuseScrollbarModule } from '@fuse/directives/scrollbar/public-api';
import { NgxPrintModule } from 'ngx-print';
import { SharedModule } from 'app/shared/shared.module';
import { RoutingOperationRoutes } from './routing-operation.routing';
import { RoutingOperationComponent } from './routing-operation.component';
import { RoutingOperationListComponent } from './list/list.component';
import { RoutingOperationDetailsComponent } from './details/details.component';

@NgModule({
    declarations: [
        RoutingOperationComponent,
        RoutingOperationListComponent,
        RoutingOperationDetailsComponent
    ],
    imports: [
        RouterModule.forChild(RoutingOperationRoutes),
        DragDropModule,
        NgxPrintModule,
        MatButtonModule,
        MatCheckboxModule,
        MatFormFieldModule,
        MatIconModule,
        MatInputModule,
        MatMenuModule,
        MatPaginatorModule,
        MatProgressBarModule,
        MatSelectModule,
        MatSnackBarModule,
        MatSortModule,
        MatTooltipModule,
        FuseAlertModule,
        FuseDrawerModule,
        FuseScrollbarModule,
        SharedModule
    ]
})
export class RoutingOperationModule {
}
