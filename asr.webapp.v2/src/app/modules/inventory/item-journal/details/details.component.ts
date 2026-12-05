import { ChangeDetectorRef, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, Observable, of, Subject } from 'rxjs';
import { catchError, switchMap, takeUntil, tap } from 'rxjs/operators';
import { FuseAlertService } from '@fuse/components/alert';
import { OpResult } from 'app/core/type/result/result.types';
import { parseStockableKey, PRODUCT, StockableLookupService, StockableOption, stockableKey } from '../../shared/stockable/stockable-lookup.service';
import { ItemJournalService } from '../item-journal.service';
import {
    ENTRY_TYPE_IN, ENTRY_TYPE_OUT, EntryTypeOption, ItemJournal, ItemJournalLine, JOURNAL_STATUS_CANCELLED, JOURNAL_STATUS_DRAFT,
    JOURNAL_STATUS_POSTED, JOURNAL_TYPE_ADJUSTMENT, JOURNAL_TYPE_OPENING, JOURNAL_TYPE_PHYSICAL_COUNT, JournalTypeOption,
    toInputDate, UnitOption, VariantOption, WarehouseOption
} from '../item-journal.types';

/** An empty input means "not given"; anything else is sent as a number. */
function toNumber(value: any): number {
    return value === null || value === undefined || value === '' ? null : Number(value);
}

/**
 * One form for every item journal type - opening balance, adjustment, physical count. The type (header) decides
 * the rows: an adjustment row says In or Out, a count row holds the counted quantity, an opening row only adds.
 * A Draft can be saved half-filled; Post writes it to stock and makes it read-only; Cancel drops a draft or
 * undoes a posted journal.
 */
@Component({
    selector: 'item-journal-details',
    templateUrl: './details.component.html',
    encapsulation: ViewEncapsulation.None
})
export class ItemJournalDetailsComponent implements OnInit, OnDestroy {
    readonly typeOpening = JOURNAL_TYPE_OPENING;
    readonly typeAdjustment = JOURNAL_TYPE_ADJUSTMENT;
    readonly typeCount = JOURNAL_TYPE_PHYSICAL_COUNT;

    id: number = 0;
    titleInfo: string = 'New Item Journal';
    isLoading: boolean = false;
    actionDisable: boolean = false;
    journal: ItemJournal = new ItemJournal();
    journalTypes: JournalTypeOption[] = [];
    entryTypes: EntryTypeOption[] = [];
    stockables: StockableOption[] = [];
    warehouses: WarehouseOption[] = [];
    /** Per item: the units a quantity may be given in (stock unit first) and the variants. */
    unitsByItem: { [key: string]: UnitOption[] } = {};
    variantsByItem: { [key: string]: VariantOption[] } = {};
    _result: OpResult = new OpResult();
    form: FormGroup;

    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(private stockablesLookup: StockableLookupService,
                private service: ItemJournalService,
                private _formBuilder: FormBuilder,
                private cdr: ChangeDetectorRef,
                private route: ActivatedRoute,
                private _fuseAlertService: FuseAlertService) {
    }

    get lines(): FormArray {
        return this.form.get('lines') as FormArray;
    }

    get journalTypeId(): number {
        return this.form.getRawValue().journalTypeId;
    }

    get isDraft(): boolean {
        return !this.journal.status || this.journal.status === JOURNAL_STATUS_DRAFT;
    }

    get isPosted(): boolean {
        return this.journal.status === JOURNAL_STATUS_POSTED;
    }

    get isCancelled(): boolean {
        return this.journal.status === JOURNAL_STATUS_CANCELLED;
    }

    ngOnInit(): void {
        this.form = this._formBuilder.group({
            journalTypeId: [JOURNAL_TYPE_ADJUSTMENT, Validators.required],
            postingDate: [toInputDate(new Date().getTime())],
            documentDate: [null],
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

    addLine(line?: ItemJournalLine): void {
        const l = line || new ItemJournalLine();
        this.lines.push(this._formBuilder.group({
            itemJournalLineId: [l.itemJournalLineId],
            entryTypeId: [l.entryTypeId],
            itemKey: [stockableKey(l.itemTypeId, l.itemId)],
            serialNumbers: [l.serialNumbers || []],
            itemVariantId: [l.itemVariantId],
            warehouseId: [l.warehouseId],
            unitId: [l.unitId],
            quantity: [l.quantity, [Validators.min(0)]],
            unitCost: [l.unitCost, [Validators.min(0)]],
            description: [l.description, [Validators.maxLength(200)]],
        }));
        this.lockType();
    }

    removeLine(index: number): void {
        this.lines.removeAt(index);
        this.lockType();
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

    /** Stock leaving (an adjustment Out) picks serials from the warehouse; stock coming in by hand types them. */
    serialMode(index: number): 'pick' | 'type' {
        return this.journalTypeId === JOURNAL_TYPE_ADJUSTMENT && this.lines.at(index).get('entryTypeId').value === ENTRY_TYPE_OUT ? 'pick' : 'type';
    }

    serialHint(index: number): string {
        if (this.journalTypeId === JOURNAL_TYPE_PHYSICAL_COUNT)
            return 'More found than in stock: type the new serials. Fewer found: type the serials that are missing';
        return null;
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

    /** Saves the draft (create or edit); the form then edits the stored journal. */
    save(): void {
        this.persist().subscribe({
            next: () => this.showResult(true, 'The journal was saved'),
            error: (err) => this.showResult(false, ItemJournalService.errorDetail(err) || 'Could not save the journal')
        });
    }

    /** Saves, then posts: the lines go to stock and the journal becomes read-only. */
    post(): void {
        this.persist().pipe(switchMap(saved => this.service.post(saved.itemJournalId))).subscribe({
            next: (posted) => {
                this.setFormValues(posted);
                this.showResult(true, 'The journal was posted - stock is updated');
            },
            error: (err) => this.showResult(false, ItemJournalService.errorDetail(err) || 'Could not post the journal')
        });
    }

    cancelJournal(): void {
        const question = this.isPosted
            ? 'Cancel this posted journal? Its stock movements will be undone.'
            : 'Cancel this draft journal?';
        if (!this.id || !window.confirm(question))
            return;
        this.busy();
        this.service.cancel(this.id).pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (cancelled) => {
                this.setFormValues(cancelled);
                this.showResult(true, 'The journal was cancelled');
            },
            error: (err) => this.showResult(false, ItemJournalService.errorDetail(err) || 'Could not cancel the journal')
        });
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Private methods
    // -----------------------------------------------------------------------------------------------------

    private persist(): Observable<ItemJournal> {
        if (this.form.invalid) {
            this.form.markAllAsTouched();
            return new Observable(sub => sub.error({ error: { detail: 'Please correct the highlighted fields' } }));
        }
        this.busy();
        const v = this.form.getRawValue();
        const type = v.journalTypeId;
        const body: ItemJournal = {
            ...this.journal,
            itemJournalId: this.id > 0 ? this.id : null,
            journalTypeId: type,
            postingDate: v.postingDate || null,
            documentDate: v.documentDate || null,
            description: (v.description || '').trim() || null,
            lines: v.lines.map((l: any) => ({
                itemJournalLineId: l.itemJournalLineId,
                entryTypeId: type === JOURNAL_TYPE_ADJUSTMENT ? l.entryTypeId : (type === JOURNAL_TYPE_OPENING ? ENTRY_TYPE_IN : null),
                ...parseStockableKey(l.itemKey),
                serialNumbers: l.serialNumbers || [],
                itemVariantId: l.itemVariantId || null,
                warehouseId: l.warehouseId,
                unitId: l.unitId,
                quantity: toNumber(l.quantity),
                unitCost: type === JOURNAL_TYPE_PHYSICAL_COUNT ? null : toNumber(l.unitCost),
                description: (l.description || '').trim() || null,
            })),
        };
        const request = this.id > 0 ? this.service.edit(body) : this.service.create(body);
        return request.pipe(takeUntil(this._unsubscribeAll), tap(saved => {
            this.id = saved.itemJournalId;
            this.setFormValues(saved);
        }));
    }

    private loadData(): void {
        this.isLoading = true;
        const failed: string[] = [];
        const requests: Observable<any>[] = [
            this.load(this.service.getJournalTypes(), 'journal types', failed, d => this.journalTypes = d || []),
            this.load(this.service.getEntryTypes(), 'entry types', failed, d => this.entryTypes = d || []),
            this.load(this.stockablesLookup.getAll(), 'materials and products', failed, d => this.stockables = d || []),
            this.load(this.service.getWarehouses(), 'warehouses', failed, d => this.warehouses = d || []),
        ];
        if (this.id > 0)
            requests.push(this.load(this.service.getJournal(this.id), 'journal', failed, d => this.journal = d || new ItemJournal()));
        forkJoin(requests).pipe(takeUntil(this._unsubscribeAll)).subscribe(() => {
            if (this.id > 0 && this.journal.itemJournalId) {
                // Each line's item needs its units and variants before the row can show them
                const itemIds = Array.from(new Set((this.journal.lines || []).map(l => stockableKey(l.itemTypeId, l.itemId)).filter(i => !!i)));
                forkJoin(itemIds.length > 0 ? itemIds.map(i => this.loadItem(i)) : [of(null)]).subscribe(() => {
                    this.setFormValues(this.journal);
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

    private setFormValues(data: ItemJournal): void {
        if (!data)
            return;
        this.journal = data;
        this.titleInfo = data.journalNumber || 'New Item Journal';
        this.form.patchValue({
            journalTypeId: data.journalTypeId,
            postingDate: toInputDate(data.postingDate),
            documentDate: toInputDate(data.documentDate),
            description: data.description,
        }, { emitEvent: false });
        this.lines.clear();
        (data.lines || []).forEach(l => this.addLine(l));
        if (this.isDraft)
            this.form.enable({ emitEvent: false });
        else
            this.form.disable({ emitEvent: false });
        this.lockType();
    }

    /** The type decides what the rows mean, so it is chosen before the first row and then kept. */
    private lockType(): void {
        const type = this.form.get('journalTypeId');
        if (this.lines.length > 0 || !this.isDraft)
            type.disable({ emitEvent: false });
        else
            type.enable({ emitEvent: false });
    }

    private busy(): void {
        this.dismissAlert('successMessage');
        this.dismissAlert('errorMessage');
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

    private dismissAlert(name: string): void {
        this._fuseAlertService.dismiss(name);
    }
}
