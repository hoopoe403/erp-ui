import { ChangeDetectorRef, Component, OnDestroy, OnInit, ViewChild, ViewEncapsulation } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, Observable, of, Subject } from 'rxjs';
import { catchError, debounceTime, takeUntil, tap } from 'rxjs/operators';
import { FuseAlertService } from '@fuse/components/alert';
import { OpResult } from 'app/core/type/result/result.types';
import { ProductionOrderAction, ProductionOrderService } from '../production-order.service';
import { SerialNumberService } from 'app/modules/inventory/serial-number/serial-number.service';
import { SerialNumber, SOURCE_TYPE_PRODUCTION } from 'app/modules/inventory/serial-number/serial-number.types';
import { SerialLabelsComponent } from 'app/modules/inventory/serial-number/labels/serial-labels.component';
import {
    availability, AvailabilityOption, MakeableOption, PRODUCTION_ORDER_STATUS_IN_PROGRESS, PRODUCTION_ORDER_STATUS_PLANNED,
    PRODUCTION_ORDER_STATUS_RELEASED, ProductionOrder, ProductionOrderComponent, ProductionOrderRequest, toInputDate, WarehouseOption
} from '../production-order.types';

function trimmed(value: any): string {
    return (value || '').toString().trim() || null;
}

/**
 * One production order. What to make, how many, by when and the two warehouses are set while it is Planned; the components
 * (first-level materials) and steps are copied from the item's active routing on every save. Release it, then post output as it
 * is made (the materials are consumed - backflush); Finish closes it. A short material that has its own routing can get its
 * own production order from the components table.
 */
@Component({
    selector: 'production-order-details',
    templateUrl: './details.component.html',
    encapsulation: ViewEncapsulation.None
})
export class ProductionOrderDetailsComponent implements OnInit, OnDestroy {
    id: number = 0;
    titleInfo: string = 'New Production Order';
    isLoading: boolean = false;
    actionDisable: boolean = false;
    order: ProductionOrder = new ProductionOrder();
    makeables: MakeableOption[] = [];
    filteredMakeables: MakeableOption[] = [];
    makeSearch: FormControl = new FormControl();
    productionWarehouses: WarehouseOption[] = [];
    warehouses: WarehouseOption[] = [];
    outputQuantity: FormControl = new FormControl(null, [Validators.min(0)]);
    postingDate: FormControl = new FormControl(toInputDate(new Date().getTime()));
    _result: OpResult = new OpResult();
    form: FormGroup;
    /** The serial numbers of what this order made (its output postings). */
    madeSerials: SerialNumber[] = [];
    @ViewChild(SerialLabelsComponent, { static: true }) labels: SerialLabelsComponent;

    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(private service: ProductionOrderService,
                private serialNumbers: SerialNumberService,
                private _formBuilder: FormBuilder,
                private cdr: ChangeDetectorRef,
                private route: ActivatedRoute,
                private router: Router,
                private _fuseAlertService: FuseAlertService) {
    }

    get isEditable(): boolean {
        return !this.order.status || this.order.status === PRODUCTION_ORDER_STATUS_PLANNED;
    }

    get isPlanned(): boolean {
        return this.order.status === PRODUCTION_ORDER_STATUS_PLANNED;
    }

    get canPostOutput(): boolean {
        return this.order.status === PRODUCTION_ORDER_STATUS_RELEASED || this.order.status === PRODUCTION_ORDER_STATUS_IN_PROGRESS;
    }

    get isInProgress(): boolean {
        return this.order.status === PRODUCTION_ORDER_STATUS_IN_PROGRESS;
    }

    get isOpen(): boolean {
        return this.isPlanned || this.canPostOutput;
    }

    get remaining(): number {
        return Math.max(0, (this.order.quantity || 0) - (this.order.quantityFinished || 0));
    }

    get availabilityInfo(): AvailabilityOption {
        return availability(this.order.availabilityId);
    }

    ngOnInit(): void {
        this.form = this._formBuilder.group({
            makeKey: [null, [Validators.required]],
            quantity: [null, [Validators.required, Validators.min(0.000001)]],
            dueDate: [null],
            productionWarehouseId: [null, [Validators.required]],
            outputWarehouseId: [null, [Validators.required]],
            description: [null, [Validators.maxLength(500)]],
        });
        this.makeSearch.valueChanges.pipe(takeUntil(this._unsubscribeAll), debounceTime(200)).subscribe(value => {
            if (typeof value === 'string') {
                this.form.patchValue({ makeKey: null });
                this.filter(value);
            }
        });
        this.id = Number(this.route.snapshot.paramMap.get('id'));
        this.loadData();
    }

    ngOnDestroy(): void {
        this._unsubscribeAll.next(null);
        this._unsubscribeAll.complete();
    }

    makeableLabel(option: MakeableOption): string {
        return option && option.key ? (option.code + ' - ' + option.name) : '';
    }

    makeableSelected(option: MakeableOption): void {
        this.form.patchValue({ makeKey: option ? option.key : null });
    }

    canProduce(component: ProductionOrderComponent): boolean {
        return this.isOpen && component.hasRouting && component.quantityShort > 0;
    }

    save(): void {
        if (this.form.invalid) {
            this.form.markAllAsTouched();
            this.showResult(false, 'Please choose what to make, how many and both warehouses');
            return;
        }
        this.busy();
        const isNew = !(this.id > 0);
        this.persist().subscribe({
            next: (saved) => {
                this.showResult(true, 'The production order was saved');
                if (isNew)
                    this.router.navigate(['/production/production-order/details', saved.productionOrderId], { replaceUrl: true });
            },
            error: (err) => this.showResult(false, ProductionOrderService.errorDetail(err) || 'Could not save the production order')
        });
    }

    release(): void {
        this.change('release', 'The production order was released', 'Could not release the production order');
    }

    finish(): void {
        this.change('finish', 'The production order is finished', 'Could not finish the production order');
    }

    cancelOrder(): void {
        this.change('cancel', 'The production order was cancelled', 'Could not cancel the production order');
    }

    postOutput(): void {
        const quantity = Number(this.outputQuantity.value);
        if (!(quantity > 0)) {
            this.showResult(false, 'Please enter how many were made');
            return;
        }
        this.busy();
        this.service.postOutput(this.id, quantity, this.postingDate.value).pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (saved) => {
                this.setOrder(saved);
                this.outputQuantity.reset(null);
                this.showResult(true, 'The output was posted and the materials consumed');
            },
            error: (err) => this.showResult(false, ProductionOrderService.errorDetail(err) || 'Could not post the output')
        });
    }

    printLabels(): void {
        if (!this.labels.print(this.madeSerials))
            this.showResult(false, 'The browser blocked the print window - allow pop-ups for this site');
    }

    produce(component: ProductionOrderComponent): void {
        this.busy();
        this.service.produceComponent(this.id, component.productionOrderComponentId).pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (child) => {
                this.showResult(true, 'Production order ' + child.productionOrderNumber + ' was created for ' + component.itemName);
                this.reload();
            },
            error: (err) => this.showResult(false, ProductionOrderService.errorDetail(err) || 'Could not create the production order')
        });
    }

    private change(action: ProductionOrderAction, success: string, failure: string): void {
        this.busy();
        this.service.changeStatus(this.id, action).pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (saved) => {
                this.setOrder(saved);
                this.showResult(true, success);
            },
            error: (err) => this.showResult(false, ProductionOrderService.errorDetail(err) || failure)
        });
    }

    private persist(): Observable<ProductionOrder> {
        const f = this.form.getRawValue();
        const made = this.makeables.find(m => m.key === f.makeKey);
        const body: ProductionOrderRequest = {
            productionOrderId: this.id > 0 ? this.id : null,
            itemTypeId: made ? made.itemTypeId : null,
            itemId: made ? made.itemId : null,
            quantity: f.quantity === null || f.quantity === '' ? null : Number(f.quantity),
            dueDate: f.dueDate || null,
            productionWarehouseId: f.productionWarehouseId,
            outputWarehouseId: f.outputWarehouseId,
            description: trimmed(f.description),
        };
        const request = this.id > 0 ? this.service.edit(body) : this.service.create(body);
        return request.pipe(takeUntil(this._unsubscribeAll), tap(saved => {
            this.id = saved.productionOrderId;
            this.setOrder(saved);
        }));
    }

    private loadData(): void {
        this.isLoading = true;
        const failed: string[] = [];
        const requests: Observable<any>[] = [
            this.load(this.service.getMakeables(), 'items and products', failed, d => this.makeables = d || []),
            this.load(this.service.getProductionWarehouses(), 'production warehouses', failed, d => this.productionWarehouses = d || []),
            this.load(this.service.getWarehouses(), 'warehouses', failed, d => this.warehouses = d || []),
        ];
        if (this.id > 0)
            requests.push(this.load(this.service.getOrder(this.id), 'production order', failed, d => this.order = d || new ProductionOrder()));
        forkJoin(requests).pipe(takeUntil(this._unsubscribeAll)).subscribe(() => {
            if (this.id > 0 && this.order.productionOrderId) {
                this.setOrder(this.order);
            } else if (this.productionWarehouses.length === 1) {
                this.form.patchValue({ productionWarehouseId: this.productionWarehouses[0].warehouseId });
            }
            this.filter('');
            this.isLoading = false;
            if (failed.length > 0)
                this.showResult(false, 'Could not load the ' + failed.join(', '));
            this.cdr.detectChanges();
        });
    }

    private reload(): void {
        this.service.getOrder(this.id).pipe(takeUntil(this._unsubscribeAll)).subscribe(order => {
            this.setOrder(order);
            this.cdr.detectChanges();
        });
    }

    private load<T>(request: Observable<T>, name: string, failed: string[], apply: (d: T) => void): Observable<any> {
        return request.pipe(tap(apply), catchError(() => {
            failed.push(name);
            return of(null);
        }));
    }

    private setOrder(order: ProductionOrder): void {
        this.order = order || new ProductionOrder();
        this.loadSerials();
        this.titleInfo = this.order.productionOrderNumber || 'New Production Order';
        const key = this.order.itemId ? (this.order.itemTypeId || 1) + ':' + this.order.itemId : null;
        const made = this.makeables.find(m => m.key === key)
            || (key ? { key, itemTypeId: this.order.itemTypeId, itemId: this.order.itemId, code: this.order.itemCode, name: this.order.itemName } : null);
        this.form.patchValue({
            makeKey: key,
            quantity: this.order.quantity,
            dueDate: toInputDate(this.order.dueDate),
            productionWarehouseId: this.order.productionWarehouseId,
            outputWarehouseId: this.order.outputWarehouseId,
            description: this.order.description,
        }, { emitEvent: false });
        this.makeSearch.setValue(made, { emitEvent: false });
        if (this.isEditable) {
            this.form.enable({ emitEvent: false });
            this.makeSearch.enable({ emitEvent: false });
        } else {
            this.form.disable({ emitEvent: false });
            this.makeSearch.disable({ emitEvent: false });
        }
    }

    /** Only products get serial numbers; nothing to read before output was posted. */
    private loadSerials(): void {
        if (!this.order.productionOrderId || !this.order.quantityFinished && this.madeSerials.length === 0) {
            this.madeSerials = [];
            return;
        }
        this.serialNumbers.getSerialsOf(SOURCE_TYPE_PRODUCTION, this.order.productionOrderId).pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: serials => {
                this.madeSerials = serials;
                this.cdr.detectChanges();
            },
            error: () => this.madeSerials = []
        });
    }

    /** Up to 50 matches - there may be thousands of materials. */
    private filter(text: string): void {
        const t = (text || '').trim().toLowerCase();
        this.filteredMakeables = (t ? this.makeables.filter(m => (m.code || '').toLowerCase().includes(t) || (m.name || '').toLowerCase().includes(t))
            : this.makeables).slice(0, 50);
        this.cdr.detectChanges();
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
