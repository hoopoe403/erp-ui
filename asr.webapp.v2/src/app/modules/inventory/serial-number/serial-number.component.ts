import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, OnDestroy, OnInit, ViewChild, ViewEncapsulation } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { PageEvent } from '@angular/material/paginator';
import { Sort } from '@angular/material/sort';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import { fuseAnimations } from '@fuse/animations';
import { Paging } from 'app/core/type/paging/paging.type';
import { SerialNumberService } from './serial-number.service';
import { SerialNumber, SerialNumberSearch, WarehouseOption } from './serial-number.types';
import { SerialLabelsComponent } from './labels/serial-labels.component';

/**
 * Serial numbers: scan (or type) a serial to see where that unit is, how much of it is left and everything that moved it; the
 * list below is paged on the server (first load: what is in stock). Tick serials to print their labels.
 */
@Component({
    selector: 'serial-number',
    templateUrl: './serial-number.component.html',
    styles: [
        /* language=SCSS */
        `
            .serial-grid {
                grid-template-columns: 40px 130px auto 80px;

                @screen lg {
                    grid-template-columns: 40px 130px minmax(180px, auto) 160px 110px 170px 110px;
                }
            }
        `
    ],
    animations: fuseAnimations,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class SerialNumberComponent implements OnInit, OnDestroy {
    @ViewChild('scanInput', { static: true }) scanInput: ElementRef<HTMLInputElement>;
    @ViewChild(SerialLabelsComponent, { static: true }) labels: SerialLabelsComponent;

    serials: SerialNumber[] = [];
    selected: { [id: number]: SerialNumber } = {};
    current: SerialNumber;
    warehouses: WarehouseOption[] = [];
    isLoading: boolean;
    loadError: string;
    scanError: string;
    message: string;
    pagination: Paging = { pageNumber: 1, pageSize: 50, length: 0, flag: true, sort: 'serialNo', order: 'desc' };
    scanControl: FormControl = new FormControl();
    searchInputControl: FormControl = new FormControl();
    frmAdvancedSearch = new FormGroup({
        warehouseIdList: new FormControl([]),
        inStockOnly: new FormControl(true),
    });

    private onInit = true;
    private request: Subscription;
    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(private service: SerialNumberService, private _changeDetectorRef: ChangeDetectorRef) {
    }

    get selectedCount(): number {
        return Object.keys(this.selected).length;
    }

    get allOnPageSelected(): boolean {
        return this.serials.length > 0 && this.serials.every(s => !!this.selected[s.serialNumberId]);
    }

    ngOnInit(): void {
        this.searchInputControl.valueChanges
            .pipe(takeUntil(this._unsubscribeAll), debounceTime(300), distinctUntilChanged())
            .subscribe(() => this.firstPage());
        this.service.getWarehouses().pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: w => this.set(() => this.warehouses = w || []),
            error: () => this.set(() => this.warehouses = [])
        });
        this.load();
        setTimeout(() => this.scanInput.nativeElement.focus());
    }

    ngOnDestroy(): void {
        this._unsubscribeAll.next(null);
        this._unsubscribeAll.complete();
    }

    /** A scanner types the serial and presses Enter. */
    scan(): void {
        const no = (this.scanControl.value || '').trim();
        if (!no) {
            return;
        }
        this.scanError = null;
        this.service.scan(no).pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: serial => this.set(() => {
                this.current = serial;
                this.scanControl.setValue('');
                this.scanInput.nativeElement.focus();
            }),
            error: err => this.set(() => {
                this.current = null;
                this.scanError = SerialNumberService.errorDetail(err) || 'Could not look up ' + no;
                this.scanInput.nativeElement.select();
            })
        });
    }

    open(serial: SerialNumber): void {
        this.service.getSerial(serial.serialNumberId).pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: s => this.set(() => this.current = s),
            error: err => this.set(() => this.scanError = SerialNumberService.errorDetail(err) || 'Could not load ' + serial.serialNo)
        });
    }

    toggle(serial: SerialNumber, checked: boolean): void {
        if (checked) {
            this.selected[serial.serialNumberId] = serial;
        } else {
            delete this.selected[serial.serialNumberId];
        }
    }

    toggleAll(checked: boolean): void {
        this.serials.forEach(s => this.toggle(s, checked));
    }

    clearSelection(): void {
        this.selected = {};
    }

    printSelected(): void {
        this.print(Object.keys(this.selected).map(id => this.selected[+id]));
    }

    printCurrent(): void {
        if (this.current) {
            this.print([this.current]);
        }
    }

    advancedSearch(): void {
        this.onInit = false;
        this.firstPage();
    }

    resetAdvancedSearch(): void {
        this.frmAdvancedSearch.reset({ warehouseIdList: [], inStockOnly: true });
        this.onInit = true;
        this.firstPage();
    }

    pageChanged(event: PageEvent): void {
        this.pagination.pageNumber = event.pageIndex + 1;
        this.pagination.pageSize = event.pageSize;
        this.pagination.flag = false;
        this.load();
    }

    sortChanged(sort: Sort): void {
        this.pagination.sort = sort.direction ? sort.active : 'serialNo';
        this.pagination.order = sort.direction || 'desc';
        this.firstPage();
    }

    trackByFn(index: number, item: SerialNumber): any {
        return item.serialNumberId || index;
    }

    private print(serials: SerialNumber[]): void {
        if (serials.length === 0) {
            return;
        }
        this.message = this.labels.print(serials) ? null : 'The browser blocked the print window - allow pop-ups for this site';
        this._changeDetectorRef.markForCheck();
    }

    private firstPage(): void {
        this.pagination.pageNumber = 1;
        this.pagination.flag = true;
        this.load();
    }

    private load(): void {
        this.isLoading = true;
        this.loadError = null;
        const f = this.frmAdvancedSearch.value;
        const text = (this.searchInputControl.value || '').trim();
        const search: SerialNumberSearch = {
            searchText: text || null,
            warehouseIdList: this.onInit ? [] : (f.warehouseIdList || []),
            inStockOnly: this.onInit ? true : !!f.inStockOnly,
            page: { ...this.pagination }
        };
        const request = this.onInit ? this.service.getSerialsOnInit(search) : this.service.getSerials(search);
        if (this.request) {
            this.request.unsubscribe();
        }
        this.request = request.pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (list) => this.set(() => {
                this.serials = (list && list.serialNumbers) || [];
                if (list && list.page && list.page.length != null) {
                    this.pagination.length = list.page.length;
                }
                this.isLoading = false;
            }),
            error: (err) => this.set(() => {
                this.serials = [];
                this.pagination.length = 0;
                this.loadError = SerialNumberService.errorDetail(err) || 'Could not load the serial numbers. Please reload the page or contact the administrator';
                this.isLoading = false;
            })
        });
    }

    private set(change: () => void): void {
        change();
        this._changeDetectorRef.markForCheck();
    }
}
