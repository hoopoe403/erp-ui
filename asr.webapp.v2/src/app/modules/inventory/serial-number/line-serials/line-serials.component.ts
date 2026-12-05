import { ChangeDetectorRef, Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { FormControl } from '@angular/forms';
import { catchError } from 'rxjs/operators';
import { of } from 'rxjs';
import { SerialNumberService } from '../serial-number.service';
import { SerialNumber } from '../serial-number.types';

/**
 * The serial numbers of one product line of a stock document. {@code mode}:
 * <ul>
 *   <li>'pick' - stock leaves {@code warehouseId}: choose from the serials of that product (and variant) in stock there;</li>
 *   <li>'type' - stock comes in by hand: type them, one per line or separated by commas (a barcode scanner ends each with Enter).</li>
 * </ul>
 * The control holds the list of serial numbers; how many are needed is checked when the document is posted.
 */
@Component({
    selector: 'line-serials',
    template: `
        <ng-container [ngSwitch]="mode">
            <mat-form-field *ngSwitchCase="'pick'" appearance="outline" floatLabel="always" class="w-full">
                <mat-label>Serial numbers leaving ({{count}}{{quantityText}})</mat-label>
                <mat-select multiple [formControl]="control" [placeholder]="warehouseId ? (options.length ? 'Pick the serials that leave' : 'None in stock in this warehouse') : 'Choose the warehouse first'">
                    <mat-option *ngFor="let s of options" [value]="s.serialNo">
                        <span class="font-mono">{{s.serialNo}}</span>
                        <span *ngIf="s.quantityRemaining !== 1" class="text-secondary ml-2">{{s.quantityRemaining | number:'1.0-3'}} {{s.unitName}}</span>
                    </mat-option>
                </mat-select>
                <mat-hint *ngIf="loadError" class="text-red-600">{{loadError}}</mat-hint>
            </mat-form-field>
            <mat-form-field *ngSwitchCase="'type'" appearance="outline" floatLabel="always" class="w-full">
                <mat-label>Serial numbers coming in ({{count}}{{quantityText}})</mat-label>
                <textarea matInput rows="2" [value]="text" [disabled]="control.disabled" (input)="typed($any($event.target).value)"
                    placeholder="Type or scan - one per line"></textarea>
                <mat-hint>{{hint || 'One per piece, or one for the whole package'}}</mat-hint>
            </mat-form-field>
        </ng-container>`
})
export class LineSerialsComponent implements OnChanges {
    @Input() control: FormControl;
    @Input() mode: 'pick' | 'type' = 'type';
    @Input() itemTypeId: number;
    @Input() itemId: number;
    @Input() itemVariantId: number;
    @Input() warehouseId: number;
    @Input() quantity: number;
    @Input() hint: string;

    options: SerialNumber[] = [];
    loadError: string;
    text = '';

    constructor(private service: SerialNumberService, private cdr: ChangeDetectorRef) {
    }

    get count(): number {
        return (this.control && this.control.value || []).length;
    }

    get quantityText(): string {
        return this.quantity ? ' of ' + this.quantity : '';
    }

    ngOnChanges(changes: SimpleChanges): void {
        if (this.mode === 'type') {
            this.text = (this.control && this.control.value || []).join('\n');
            return;
        }
        if (changes.itemId || changes.itemVariantId || changes.warehouseId || changes.mode || changes.control) {
            this.loadOptions();
        }
    }

    typed(value: string): void {
        const list = (value || '').split(/[\n,;\t]+/).map(s => s.trim().toUpperCase()).filter(s => !!s);
        this.text = value;
        this.control.setValue(Array.from(new Set(list)));
        this.control.markAsDirty();
    }

    /** What is in stock there, plus whatever is already picked (e.g. on a posted document, those have left). */
    private loadOptions(): void {
        this.loadError = null;
        const picked: string[] = (this.control && this.control.value) || [];
        const keepPicked = (list: SerialNumber[]) => {
            const known = new Set(list.map(s => s.serialNo));
            return [...list, ...picked.filter(no => !known.has(no)).map(no => ({ serialNo: no, quantityRemaining: 1 } as SerialNumber))];
        };
        if (!this.itemId || !this.warehouseId) {
            this.options = keepPicked([]);
            return;
        }
        this.service.inStock(this.itemTypeId, this.itemId, this.itemVariantId, this.warehouseId)
            .pipe(catchError(() => {
                this.loadError = 'Could not load the serial numbers in stock';
                return of([] as SerialNumber[]);
            }))
            .subscribe(list => {
                this.options = keepPicked(list || []);
                this.cdr.detectChanges();
            });
    }
}
