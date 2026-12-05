import { ChangeDetectorRef, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormArray, FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, Observable, of, Subject } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, filter, switchMap, takeUntil, tap } from 'rxjs/operators';
import { FuseAlertService } from '@fuse/components/alert';
import { OpResult } from 'app/core/type/result/result.types';
import { SalesOrderService } from '../sales-order.service';
import {
    CustomerOption, Option, SalesOrder, SellableOption, SalesOrderLine, SalesOrderStatusChange, SALES_ORDER_STATUS_DRAFT,
    SALES_ORDER_STATUS_PENDING_APPROVAL, toInputDate, UnitOption, VariantOption, WarehouseOption
} from '../sales-order.types';

/** An empty input means "not given"; anything else is sent as a number. */
function toNumber(value: any): number {
    return value === null || value === undefined || value === '' ? null : Number(value);
}

function trimmed(value: any): string {
    return (value || '').toString().trim() || null;
}

/**
 * The sales agent's order form. A Draft can be saved half-filled (a customer is enough); empty terms are filled in from the
 * customer and the amounts are calculated by the server on every save. Submit sends it to the sales manager (Sales Order
 * Approval); while it waits the agent can withdraw it. The manager's reason (e.g. for a reject) shows in the history. An order
 * never moves stock - a shipment will.
 */
@Component({
    selector: 'sales-order-details',
    templateUrl: './details.component.html',
    encapsulation: ViewEncapsulation.None
})
export class SalesOrderDetailsComponent implements OnInit, OnDestroy {
    id: number = 0;
    titleInfo: string = 'New Sales Order';
    isLoading: boolean = false;
    actionDisable: boolean = false;
    order: SalesOrder = new SalesOrder();
    customerOptions: CustomerOption[] = [];
    customerSearch: FormControl = new FormControl();
    /** The products a line can sell, by "<type>:<id>" - materials are never sold. */
    sellables: SellableOption[] = [];
    warehouses: WarehouseOption[] = [];
    organizations: Option[] = [];
    branches: Option[] = [];
    currencies: Option[] = [];
    vatGroups: Option[] = [];
    vatProductGroups: Option[] = [];
    paymentTypes: Option[] = [];
    /** Per item: the units a quantity may be given in (stock unit first) and the variants. */
    unitsByItem: { [key: string]: UnitOption[] } = {};
    variantsByItem: { [key: string]: VariantOption[] } = {};
    _result: OpResult = new OpResult();
    form: FormGroup;

    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(private service: SalesOrderService,
                private _formBuilder: FormBuilder,
                private cdr: ChangeDetectorRef,
                private route: ActivatedRoute,
                private _fuseAlertService: FuseAlertService) {
    }

    get lines(): FormArray {
        return this.form.get('lines') as FormArray;
    }

    get isDraft(): boolean {
        return !this.order.status || this.order.status === SALES_ORDER_STATUS_DRAFT;
    }

    get isPending(): boolean {
        return this.order.status === SALES_ORDER_STATUS_PENDING_APPROVAL;
    }

    /** The newest change first. */
    get history(): SalesOrderStatusChange[] {
        return (this.order.statusHistory || []).slice().reverse();
    }

    ngOnInit(): void {
        this.form = this._formBuilder.group({
            customerId: [null, [Validators.required]],
            customerReference: [null, [Validators.maxLength(50)]],
            orderDate: [toInputDate(new Date().getTime())],
            requestedDeliveryDate: [null],
            organizationId: [null],
            branchId: [null],
            warehouseId: [null],
            currencyId: [null],
            vatGroupId: [null],
            paymentTypeId: [null],
            dueDate: [null, [Validators.min(0)]],
            discountPercent: [null, [Validators.min(0), Validators.max(100)]],
            shipToAddress: [null, [Validators.maxLength(500)]],
            description: [null, [Validators.maxLength(500)]],
            lines: this._formBuilder.array([]),
        });
        this.form.get('organizationId').valueChanges.pipe(takeUntil(this._unsubscribeAll), distinctUntilChanged())
            .subscribe(organizationId => this.loadBranches(organizationId));
        this.customerSearch.valueChanges.pipe(
            takeUntil(this._unsubscribeAll),
            filter(v => typeof v === 'string'),
            debounceTime(300),
            distinctUntilChanged(),
            switchMap(text => this.service.searchCustomers(text).pipe(catchError(() => of([]))))
        ).subscribe(customers => {
            this.customerOptions = customers;
            this.cdr.detectChanges();
        });
        this.id = Number(this.route.snapshot.paramMap.get('id'));
        this.loadData();
    }

    ngOnDestroy(): void {
        this._unsubscribeAll.next(null);
        this._unsubscribeAll.complete();
    }

    customerLabel(customer: CustomerOption): string {
        return customer && customer.customerId ? (customer.customerCode + ' - ' + customer.displayName) : '';
    }

    /** Another customer: the terms are cleared, so the new customer's are filled in on save. */
    customerSelected(customer: CustomerOption): void {
        if (!customer || customer.customerId === this.form.get('customerId').value)
            return;
        this.form.patchValue({
            customerId: customer.customerId, currencyId: null, vatGroupId: null, paymentTypeId: null, dueDate: null,
            discountPercent: null, organizationId: null, branchId: null, shipToAddress: null,
        });
    }

    /** A new line starts with the previous line's VAT product group - usually the same for the whole order. */
    addLine(line?: SalesOrderLine): void {
        const l = line || new SalesOrderLine();
        if (!line && this.lines.length > 0) {
            l.vatProductGroupId = this.lines.at(this.lines.length - 1).value.vatProductGroupId;
        } else if (!line && this.vatProductGroups.length > 0) {
            l.vatProductGroupId = this.vatProductGroups[0].id;
        }
        this.lines.push(this._formBuilder.group({
            salesOrderLineId: [l.salesOrderLineId],
            itemKey: [l.itemId ? (l.itemTypeId || 2) + ':' + l.itemId : null],
            itemVariantId: [l.itemVariantId],
            warehouseId: [l.warehouseId],
            quantity: [l.quantity, [Validators.min(0)]],
            unitId: [l.unitId],
            unitPrice: [l.unitPrice, [Validators.min(0)]],
            discountPercent: [l.discountPercent, [Validators.min(0), Validators.max(100)]],
            vatProductGroupId: [l.vatProductGroupId],
            requestedDeliveryDate: [toInputDate(l.requestedDeliveryDate)],
            description: [l.description, [Validators.maxLength(200)]],
        }));
    }

    removeLine(index: number): void {
        this.lines.removeAt(index);
    }

    /** The stored line at the same position - for the server-calculated amounts shown next to it. */
    storedLine(index: number): SalesOrderLine {
        const id = this.lines.at(index).get('salesOrderLineId').value;
        return (this.order.lines || []).find(l => l.salesOrderLineId === id) || null;
    }

    /** A new item: its units and variants are loaded, the unit becomes its stock unit, the variant is cleared. */
    itemChanged(index: number, key: string): void {
        const row = this.lines.at(index);
        row.patchValue({ itemVariantId: null, unitId: null });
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

    save(): void {
        this.persist().subscribe({
            next: () => this.showResult(true, 'The sales order was saved'),
            error: (err) => this.showResult(false, SalesOrderService.errorDetail(err) || 'Could not save the sales order')
        });
    }

    /** Saves, then sends it to the sales manager: the order waits for approval and becomes read-only. */
    submit(): void {
        this.persist().pipe(switchMap(saved => this.service.changeStatus(saved.salesOrderId, 'submit'))).subscribe({
            next: (submitted) => {
                this.setFormValues(submitted);
                this.showResult(true, 'The sales order was sent for approval');
            },
            error: (err) => this.showResult(false, SalesOrderService.errorDetail(err) || 'Could not submit the sales order')
        });
    }

    /** Takes a submitted order back, to change it. */
    withdraw(): void {
        this.run(this.service.changeStatus(this.id, 'reopen', 'Withdrawn by the sales agent'), 'The sales order is a draft again',
            'Could not withdraw the sales order');
    }

    cancelOrder(): void {
        if (!this.id || !window.confirm('Cancel this sales order?'))
            return;
        this.run(this.service.changeStatus(this.id, 'cancel'), 'The sales order was cancelled', 'Could not cancel the sales order');
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Private methods
    // -----------------------------------------------------------------------------------------------------

    private run(request: Observable<SalesOrder>, success: string, failure: string): void {
        this.busy();
        request.pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (order) => {
                this.setFormValues(order);
                this.showResult(true, success);
            },
            error: (err) => this.showResult(false, SalesOrderService.errorDetail(err) || failure)
        });
    }

    private persist(): Observable<SalesOrder> {
        if (this.form.invalid) {
            this.form.markAllAsTouched();
            const detail = this.form.get('customerId').invalid ? 'Please choose a customer' : 'Please correct the highlighted fields';
            return new Observable(sub => sub.error({ error: { detail } }));
        }
        this.busy();
        const v = this.form.getRawValue();
        const body: SalesOrder = {
            ...this.order,
            salesOrderId: this.id > 0 ? this.id : null,
            customerId: v.customerId,
            customerReference: trimmed(v.customerReference),
            orderDate: v.orderDate || null,
            requestedDeliveryDate: v.requestedDeliveryDate || null,
            organizationId: v.organizationId,
            branchId: v.branchId,
            warehouseId: v.warehouseId,
            currencyId: v.currencyId,
            vatGroupId: v.vatGroupId,
            paymentTypeId: v.paymentTypeId,
            dueDate: toNumber(v.dueDate),
            discountPercent: toNumber(v.discountPercent),
            shipToAddress: trimmed(v.shipToAddress),
            description: trimmed(v.description),
            lines: v.lines.map((l: any) => ({
                salesOrderLineId: l.salesOrderLineId,
                itemTypeId: 2,
                itemId: l.itemKey ? Number(String(l.itemKey).split(':')[1]) : null,
                itemVariantId: l.itemVariantId || null,
                warehouseId: l.warehouseId || null,
                quantity: toNumber(l.quantity),
                unitId: l.unitId,
                unitPrice: toNumber(l.unitPrice),
                discountPercent: toNumber(l.discountPercent),
                vatProductGroupId: l.vatProductGroupId,
                requestedDeliveryDate: l.requestedDeliveryDate || null,
                description: trimmed(l.description),
            })),
        };
        const request = this.id > 0 ? this.service.edit(body) : this.service.create(body);
        return request.pipe(takeUntil(this._unsubscribeAll), tap(saved => {
            this.id = saved.salesOrderId;
            this.setFormValues(saved);
        }));
    }

    private loadData(): void {
        this.isLoading = true;
        const failed: string[] = [];
        const requests: Observable<any>[] = [
            // A company sells products only - never materials
            this.load(this.service.getProducts(), 'products', failed, products => this.sellables =
                (products || []).map((x: any) => ({ key: '2:' + x.productId, itemTypeId: 2, itemId: x.productId, code: x.productCode, name: x.productName }))),
            this.load(this.service.getWarehouses(), 'warehouses', failed, d => this.warehouses = d || []),
            this.load(this.service.getOrganizations(), 'organizations', failed, d => this.organizations = d || []),
            this.load(this.service.getCurrencies(), 'currencies', failed, d => this.currencies = d || []),
            this.load(this.service.getVatGroups(), 'VAT groups', failed, d => this.vatGroups = d || []),
            this.load(this.service.getVatProductGroups(), 'VAT product groups', failed, d => this.vatProductGroups = d || []),
            this.load(this.service.getPaymentTypes(), 'payment types', failed, d => this.paymentTypes = d || []),
        ];
        if (this.id > 0)
            requests.push(this.load(this.service.getSalesOrder(this.id), 'sales order', failed, d => this.order = d || new SalesOrder()));
        forkJoin(requests).pipe(takeUntil(this._unsubscribeAll)).subscribe(() => {
            if (this.id > 0 && this.order.salesOrderId) {
                const keys = Array.from(new Set((this.order.lines || []).filter(l => !!l.itemId).map(l => (l.itemTypeId || 1) + ':' + l.itemId)));
                forkJoin(keys.length > 0 ? keys.map(k => this.loadItem(k)) : [of(null)]).subscribe(() => {
                    this.setFormValues(this.order);
                    this.finishLoading(failed);
                });
            } else {
                this.addLine();
                this.finishLoading(failed);
            }
        });
    }

    private loadBranches(organizationId: number): void {
        this.branches = [];
        if (!organizationId)
            return;
        this.service.getBranches(organizationId).pipe(catchError(() => of([]))).subscribe(b => {
            this.branches = b;
            this.cdr.detectChanges();
        });
    }

    private finishLoading(failed: string[]): void {
        this.isLoading = false;
        if (failed.length > 0)
            this.showResult(false, 'Could not load ' + failed.join(', ') + '. Please reload the page or contact the administrator');
        this.cdr.detectChanges();
    }

    /** The item's stock unit first, then its other units; and its variants. Read once per item. */
    /** A material's stock unit first, then its other units, and its variants; a product's units (primary first). Read once. */
    private loadItem(key: string): Observable<any> {
        if (this.unitsByItem[key])
            return of(null);
        const [type, id] = key.split(':').map(Number);
        if (type === 2) {
            return this.service.getProductUnits(id).pipe(catchError(() => of([])), tap(units => {
                this.unitsByItem[key] = (units || []).map(u => ({ unitId: u.unitId, unitName: u.unitName + (u.isPrimary ? ' (stock unit)' : '') }));
                this.variantsByItem[key] = [];
            }));
        }
        return forkJoin([
            this.service.getItem(id).pipe(catchError(() => of(null))),
            this.service.getVariants(id).pipe(catchError(() => of([]))),
        ]).pipe(tap(([item, variants]) => {
            const units: UnitOption[] = [];
            if (item && item.unitId)
                units.push({ unitId: item.unitId, unitName: (item.unitName || 'Stock unit') + ' (stock unit)' });
            ((item && item.unitList) || []).forEach(u => {
                if (u.unitId !== item.unitId)
                    units.push({ unitId: u.unitId, unitName: u.unitName + ' (= ' + u.conversionRate + ')' });
            });
            this.unitsByItem[key] = units;
            this.variantsByItem[key] = variants || [];
        }));
    }

    private load<T>(request: Observable<T>, name: string, failed: string[], apply: (data: T) => void): Observable<any> {
        return request.pipe(tap(data => apply(data)), catchError(() => {
            failed.push(name);
            return of(null);
        }));
    }

    private setFormValues(data: SalesOrder): void {
        if (!data)
            return;
        this.order = data;
        this.titleInfo = data.salesOrderNumber || 'New Sales Order';
        const customer: CustomerOption = data.customerId
            ? { customerId: data.customerId, customerCode: data.customerCode, displayName: data.customerDisplayName } : null;
        this.customerSearch.setValue(customer, { emitEvent: false });
        this.form.patchValue({
            customerId: data.customerId,
            customerReference: data.customerReference,
            orderDate: toInputDate(data.orderDate),
            requestedDeliveryDate: toInputDate(data.requestedDeliveryDate),
            organizationId: data.organizationId,
            branchId: data.branchId,
            warehouseId: data.warehouseId,
            currencyId: data.currencyId,
            vatGroupId: data.vatGroupId,
            paymentTypeId: data.paymentTypeId,
            dueDate: data.dueDate,
            discountPercent: data.discountPercent,
            shipToAddress: data.shipToAddress,
            description: data.description,
        });
        this.lines.clear();
        (data.lines || []).forEach(l => this.addLine(l));
        if (this.isDraft) {
            this.form.enable({ emitEvent: false });
            this.customerSearch.enable({ emitEvent: false });
        } else {
            this.form.disable({ emitEvent: false });
            this.customerSearch.disable({ emitEvent: false });
        }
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
