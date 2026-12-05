import { ChangeDetectorRef, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, Observable, of, Subject } from 'rxjs';
import { catchError, switchMap, takeUntil, tap } from 'rxjs/operators';
import { FuseAlertService } from '@fuse/components/alert';
import { OpResult } from 'app/core/type/result/result.types';
import { parseStockableKey, PRODUCT, StockableLookupService, StockableOption, stockableKey } from '../../shared/stockable/stockable-lookup.service';
import { TransferService } from '../transfer.service';
import {
    toInputDate, Transfer, TransferLine, TRANSFER_STATUS_CANCELLED, TRANSFER_STATUS_DRAFT, TRANSFER_STATUS_POSTED,
    UnitOption, VariantOption, WarehouseOption
} from '../transfer.types';

/** An empty input means "not given"; anything else is sent as a number. */
function toNumber(value: any): number {
    return value === null || value === undefined || value === '' ? null : Number(value);
}

/**
 * The transfer form: each row moves a quantity of an item from one warehouse to another, immediately on Post. A Draft
 * can be saved half-filled; Post moves the stock and makes it read-only; Cancel drops a draft or undoes a posted one.
 */
@Component({
    selector: 'transfer-details',
    templateUrl: './details.component.html',
    encapsulation: ViewEncapsulation.None
})
export class TransferDetailsComponent implements OnInit, OnDestroy {
    id: number = 0;
    titleInfo: string = 'New Transfer';
    isLoading: boolean = false;
    actionDisable: boolean = false;
    transfer: Transfer = new Transfer();
    stockables: StockableOption[] = [];
    warehouses: WarehouseOption[] = [];
    /** Per item: the units a quantity may be given in (stock unit first) and the variants. */
    unitsByItem: { [key: string]: UnitOption[] } = {};
    variantsByItem: { [key: string]: VariantOption[] } = {};
    _result: OpResult = new OpResult();
    form: FormGroup;

    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(private stockablesLookup: StockableLookupService,
                private service: TransferService,
                private _formBuilder: FormBuilder,
                private cdr: ChangeDetectorRef,
                private route: ActivatedRoute,
                private _fuseAlertService: FuseAlertService) {
    }

    get lines(): FormArray {
        return this.form.get('lines') as FormArray;
    }

    get isDraft(): boolean {
        return !this.transfer.status || this.transfer.status === TRANSFER_STATUS_DRAFT;
    }

    get isPosted(): boolean {
        return this.transfer.status === TRANSFER_STATUS_POSTED;
    }

    get isCancelled(): boolean {
        return this.transfer.status === TRANSFER_STATUS_CANCELLED;
    }

    ngOnInit(): void {
        this.form = this._formBuilder.group({
            postingDate: [toInputDate(new Date().getTime())],
            documentDate: [null],
            referenceNo: [null, [Validators.maxLength(50)]],
            description: [null, [Validators.maxLength(500)]],
            lines: this._formBuilder.array([]),
        });
        this.id = Number(this.route.snapshot.paramMap.get('id'));
        this.loadData();
    }

    ngOnDestroy(): void {
        this._unsubscribeAll.next(null);
        this._unsubscribeAll.complete();
    }

    /** A new row starts with the previous row's warehouses - usually several items move between the same two. */
    addLine(line?: TransferLine): void {
        const l = line || new TransferLine();
        if (!line && this.lines.length > 0) {
            const last = this.lines.at(this.lines.length - 1).value;
            l.fromWarehouseId = last.fromWarehouseId;
            l.toWarehouseId = last.toWarehouseId;
        }
        this.lines.push(this._formBuilder.group({
            transferLineId: [l.transferLineId],
            itemKey: [stockableKey(l.itemTypeId, l.itemId)],
            serialNumbers: [l.serialNumbers || []],
            itemVariantId: [l.itemVariantId],
            fromWarehouseId: [l.fromWarehouseId],
            toWarehouseId: [l.toWarehouseId],
            unitId: [l.unitId],
            quantity: [l.quantity, [Validators.min(0)]],
            description: [l.description, [Validators.maxLength(200)]],
        }));
    }

    removeLine(index: number): void {
        this.lines.removeAt(index);
    }

    /** A new item: its units and variants are loaded, the unit becomes its stock unit, the variant is cleared. */
    itemChanged(index: number, key: string): void {
        const row = this.lines.at(index);
        row.patchValue({ itemVariantId: null, unitId: null, serialNumbers: [] });
        if (!key)
            return;
        this.loadItem(key).subscribe(() => {
            const units = this.unitsByItem[key] || [];
            row.patchValue({ unitId: units.length > 0 ? units[0].unitId : null });
            this.cdr.detectChanges();
        });
    }

    unitsOf(index: number): UnitOption[] {
        return this.unitsByItem[this.lines.at(index).get('itemKey').value] || [];
    }

    variantsOf(index: number): VariantOption[] {
        return this.variantsByItem[this.lines.at(index).get('itemKey').value] || [];
    }

    /** A product row carries serial numbers. */
    isProduct(index: number): boolean {
        return parseStockableKey(this.lines.at(index).get('itemKey').value).itemTypeId === PRODUCT;
    }

    itemOf(index: number): { itemTypeId: number; itemId: number } {
        return parseStockableKey(this.lines.at(index).get('itemKey').value);
    }

    get products(): StockableOption[] {
        return this.stockables.filter(s => s.itemTypeId === PRODUCT);
    }

    get materials(): StockableOption[] {
        return this.stockables.filter(s => s.itemTypeId !== PRODUCT);
    }

    save(): void {
        this.persist().subscribe({
            next: () => this.showResult(true, 'The transfer was saved'),
            error: (err) => this.showResult(false, TransferService.errorDetail(err) || 'Could not save the transfer')
        });
    }

    /** Saves, then posts: the stock moves and the transfer becomes read-only. */
    post(): void {
        this.persist().pipe(switchMap(saved => this.service.post(saved.transferId))).subscribe({
            next: (posted) => {
                this.setFormValues(posted);
                this.showResult(true, 'The transfer was posted - stock has moved');
            },
            error: (err) => this.showResult(false, TransferService.errorDetail(err) || 'Could not post the transfer')
        });
    }

    cancelTransfer(): void {
        const question = this.isPosted
            ? 'Cancel this posted transfer? The stock will move back.'
            : 'Cancel this draft transfer?';
        if (!this.id || !window.confirm(question))
            return;
        this.busy();
        this.service.cancel(this.id).pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (cancelled) => {
                this.setFormValues(cancelled);
                this.showResult(true, 'The transfer was cancelled');
            },
            error: (err) => this.showResult(false, TransferService.errorDetail(err) || 'Could not cancel the transfer')
        });
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Private methods
    // -----------------------------------------------------------------------------------------------------

    private persist(): Observable<Transfer> {
        if (this.form.invalid) {
            this.form.markAllAsTouched();
            return new Observable(sub => sub.error({ error: { detail: 'Please correct the highlighted fields' } }));
        }
        this.busy();
        const v = this.form.getRawValue();
        const body: Transfer = {
            ...this.transfer,
            transferId: this.id > 0 ? this.id : null,
            postingDate: v.postingDate || null,
            documentDate: v.documentDate || null,
            referenceNo: (v.referenceNo || '').trim() || null,
            description: (v.description || '').trim() || null,
            lines: v.lines.map((l: any) => ({
                transferLineId: l.transferLineId,
                ...parseStockableKey(l.itemKey),
                serialNumbers: l.serialNumbers || [],
                itemVariantId: l.itemVariantId || null,
                fromWarehouseId: l.fromWarehouseId,
                toWarehouseId: l.toWarehouseId,
                unitId: l.unitId,
                quantity: toNumber(l.quantity),
                description: (l.description || '').trim() || null,
            })),
        };
        const request = this.id > 0 ? this.service.edit(body) : this.service.create(body);
        return request.pipe(takeUntil(this._unsubscribeAll), tap(saved => {
            this.id = saved.transferId;
            this.setFormValues(saved);
        }));
    }

    private loadData(): void {
        this.isLoading = true;
        const failed: string[] = [];
        const requests: Observable<any>[] = [
            this.load(this.stockablesLookup.getAll(), 'materials and products', failed, d => this.stockables = d || []),
            this.load(this.service.getWarehouses(), 'warehouses', failed, d => this.warehouses = d || []),
        ];
        if (this.id > 0)
            requests.push(this.load(this.service.getTransfer(this.id), 'transfer', failed, d => this.transfer = d || new Transfer()));
        forkJoin(requests).pipe(takeUntil(this._unsubscribeAll)).subscribe(() => {
            if (this.id > 0 && this.transfer.transferId) {
                const itemIds = Array.from(new Set((this.transfer.lines || []).map(l => stockableKey(l.itemTypeId, l.itemId)).filter(i => !!i)));
                forkJoin(itemIds.length > 0 ? itemIds.map(i => this.loadItem(i)) : [of(null)]).subscribe(() => {
                    this.setFormValues(this.transfer);
                    this.finishLoading(failed);
                });
            } else {
                this.addLine();
                this.finishLoading(failed);
            }
        });
    }

    private finishLoading(failed: string[]): void {
        this.isLoading = false;
        if (failed.length > 0)
            this.showResult(false, 'Could not load ' + failed.join(', ') + '. Please reload the page or contact the administrator');
        this.cdr.detectChanges();
    }

    /** The stock unit first, then the other units; and the variants. Read once per material / product. */
    private loadItem(key: string): Observable<any> {
        if (this.unitsByItem[key])
            return of(null);
        return this.stockablesLookup.unitsAndVariants(key).pipe(tap(r => {
            this.unitsByItem[key] = r.units;
            this.variantsByItem[key] = r.variants;
        }));
    }

    private load<T>(request: Observable<T>, name: string, failed: string[], apply: (data: T) => void): Observable<any> {
        return request.pipe(tap(data => apply(data)), catchError(() => {
            failed.push(name);
            return of(null);
        }));
    }

    private setFormValues(data: Transfer): void {
        if (!data)
            return;
        this.transfer = data;
        this.titleInfo = data.transferNumber || 'New Transfer';
        this.form.patchValue({
            postingDate: toInputDate(data.postingDate),
            documentDate: toInputDate(data.documentDate),
            referenceNo: data.referenceNo,
            description: data.description,
        }, { emitEvent: false });
        this.lines.clear();
        (data.lines || []).forEach(l => this.addLine(l));
        if (this.isDraft)
            this.form.enable({ emitEvent: false });
        else
            this.form.disable({ emitEvent: false });
    }

    private busy(): void {
        this._fuseAlertService.dismiss('successMessage');
        this._fuseAlertService.dismiss('errorMessage');
        this.isLoading = true;
        this.actionDisable = true;
    }

    private showResult(succeed: boolean, message: string): void {
        this.isLoading = false;
        this.actionDisable = false;
        this._result.succeed = succeed;
        this._result.message = message;
        this.cdr.detectChanges();
        this._fuseAlertService.show(succeed ? 'successMessage' : 'errorMessage');
    }
}
