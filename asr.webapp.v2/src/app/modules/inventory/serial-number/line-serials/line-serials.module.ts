import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { LineSerialsComponent } from './line-serials.component';

/** The serial numbers field of a product line - item journals and transfers. */
@NgModule({
    declarations: [LineSerialsComponent],
    imports: [CommonModule, ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatSelectModule],
    exports: [LineSerialsComponent]
})
export class LineSerialsModule {
}
