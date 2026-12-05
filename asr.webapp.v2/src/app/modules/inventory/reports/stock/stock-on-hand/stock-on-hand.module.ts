import { NgModule } from '@angular/core';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatSortModule } from '@angular/material/sort';
import { RouterModule } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { FuseDrawerModule } from '@fuse/components/drawer';
import { FuseScrollbarModule } from '@fuse/directives/scrollbar/public-api';
import { SharedModule } from 'app/shared/shared.module';
import { StockOnHandComponent } from './stock-on-hand.component';

@NgModule({
    declarations: [StockOnHandComponent],
    imports: [
        RouterModule.forChild([{ path: '', component: StockOnHandComponent }]),
        MatFormFieldModule,
        MatIconModule,
        MatInputModule,
        MatProgressBarModule,
        MatSelectModule,
        MatButtonModule,
        MatTooltipModule,
        FuseDrawerModule,
        FuseScrollbarModule,
        MatPaginatorModule,
        MatSortModule,
        SharedModule,
    ]
})
export class StockOnHandModule {
}
