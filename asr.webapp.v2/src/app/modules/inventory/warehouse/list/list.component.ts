import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
  ViewChild,
  ViewEncapsulation,
} from "@angular/core";
import { MatPaginator, PageEvent } from "@angular/material/paginator";
import { MatSort } from "@angular/material/sort";
import { Subject, merge, Observable, forkJoin, of } from "rxjs";
import { catchError, debounceTime, distinctUntilChanged, switchMap, takeUntil } from "rxjs/operators";
import { fuseAnimations } from "../../../../../@fuse/animations";
import { WarehouseService } from "../warehouse.service";
import { Paging } from "app/core/type/paging/paging.type";
import { FormControl, FormGroup } from "@angular/forms";
import { Warehouse, WarehouseSearch, WarehouseStatusOption, WAREHOUSE_DEFAULT_STATUSES } from "../warehouse.types";

@Component({
  selector: "warehouse-list",
  templateUrl: "./list.component.html",
  styles: [
    /* language=SCSS */
    `
      .warehouses-grid {
        grid-template-columns: 112px auto 40px;

        @screen sm {
          grid-template-columns: 112px auto 100px 70px;
        }

        @screen md {
          grid-template-columns: 112px 150px 370px 150px 70px;
        }

        @screen lg {
          grid-template-columns: 100px 300px auto  100px 60px;
        }
        @screen print {
          grid-template-columns: 112px 370px 370px 70px;
        }
      }
    `,
  ],
  animations: fuseAnimations,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WarehouseListComponent implements OnInit, OnDestroy {
  @ViewChild(MatPaginator) private _paginator: MatPaginator;
  @ViewChild(MatSort) private _sort: MatSort;
  pagination: Paging;
  search: WarehouseSearch = new WarehouseSearch();
  statuses: WarehouseStatusOption[] = WAREHOUSE_DEFAULT_STATUSES;
  frmAdvancedSearch = new FormGroup({
    Code: new FormControl(),
    Name: new FormControl(),
    status: new FormControl(),
  });
  searchInputControl: FormControl = new FormControl();
  isLoading: boolean;
  selectedInfoRow: Warehouse = new Warehouse();
  warehouses: Array<Warehouse> = [];
  private allWarehouses: Array<Warehouse> = [];
  private _unsubscribeAll: Subject<any> = new Subject<any>();

  constructor(private service: WarehouseService, private _changeDetectorRef: ChangeDetectorRef) {
  }

  get warehouses$(): Observable<Warehouse[]> {
    return this.service.warehouses$;
  }

  ngOnInit(): void {
    this.isLoading = true;
    this.service.pagination$.pipe(takeUntil(this._unsubscribeAll)).subscribe((pagination: Paging) => {
      if (pagination)
        this.pagination = pagination;
      this._changeDetectorRef.markForCheck();
    });

    this.service.warehouses$.pipe(takeUntil(this._unsubscribeAll)).subscribe(items => {
      this.allWarehouses = items || [];
      this.applyQuickFilter();
    });

    // The search box sits inside *transloco, so it doesn't exist yet in ngOnInit - follow its form control instead
    this.searchInputControl.valueChanges
      .pipe(takeUntil(this._unsubscribeAll), debounceTime(150), distinctUntilChanged())
      .subscribe(() => this.applyQuickFilter());

    this.loadData();
  }

  ngOnDestroy(): void {
    this._unsubscribeAll.next(null);
    this._unsubscribeAll.complete();
    this.service.disposeWarehouses$();
    this.service.disponsePaginator$();
  }

  setStatusValue(): void {
    this.search.statusIdList = this.frmAdvancedSearch.controls["status"].value || [];
  }

  warehouseSearch(): void {
    this.search.warehouseCode = this.frmAdvancedSearch.controls["Code"].value;
    this.search.warehouseName = this.frmAdvancedSearch.controls["Name"].value;
    this.search.statusIdList = this.frmAdvancedSearch.controls["status"].value || [];
    this.pagination.flag = true;
    this.pagination.pageNumber = 1;
    this.pagination.length = 0;
    this.getWarehouses();
  }

  resetAdvancedSearch(): void {
    this.frmAdvancedSearch.controls["Code"].setValue(null);
    this.frmAdvancedSearch.controls["Name"].setValue(null);
    this.frmAdvancedSearch.controls["status"].setValue([]);
  }

  handlePageEvent(event: PageEvent): void {
    this.pagination.length = event.length;
    this.pagination.pageSize = event.pageSize;
    this.pagination.pageNumber = event.pageIndex + 1;
    this.pagination.flag = false;
    this.getWarehouses();
  }

  trackByFn(index: number, item: Warehouse): any {
    return item.warehouseId || index;
  }

  // -----------------------------------------------------------------------------------------------------
  // @ Private methods
  // -----------------------------------------------------------------------------------------------------

  private loadData(): void {
    this.pagination = new Paging();
    this.pagination.flag = true;
    this.pagination.length = 0;
    this.pagination.order = "asc";
    this.pagination.pageNumber = 1;
    this.pagination.pageSize = 400;
    this.pagination.sort = "warehouseName";
    this.search.page = this.pagination;
    forkJoin([
      this.service.getWarehousesOnInit(this.search).pipe(catchError(() => of(null))),
      this.service.getStatuses().pipe(catchError(() => of(WAREHOUSE_DEFAULT_STATUSES))),
    ]).subscribe(([, statuses]) => {
      this.statuses = statuses;
      const defaults = statuses.filter(s => s.isDefault === 1).map(s => s.statusId);
      this.frmAdvancedSearch.controls["status"].setValue(defaults);
      this.search.statusIdList = defaults;
      this.isLoading = false;
      // Render the list first: the sort header and paginator only exist once it is on screen
      this._changeDetectorRef.detectChanges();
      this.setPaginatorAndSort();
    });
  }

  private setPaginatorAndSort(): void {
    if (!this._sort || !this._paginator)
      return;
    this._sort.sortChange.pipe(takeUntil(this._unsubscribeAll)).subscribe(() => this._paginator.pageIndex = 0);
    merge(this._sort.sortChange, this._paginator.page)
      .pipe(
        takeUntil(this._unsubscribeAll),
        switchMap(() => {
          this.isLoading = true;
          this.pagination.order = this._sort.direction;
          this.pagination.sort = this._sort.active;
          this.search.page = this.pagination;
          return this.service.getWarehouses(this.search).pipe(catchError(() => of(null)));
        })
      )
      .subscribe(() => {
        this.isLoading = false;
        this._changeDetectorRef.markForCheck();
      });
  }

  private getWarehouses(): void {
    this.isLoading = true;
    this.search.page = this.pagination;
    this.service.getWarehouses(this.search).pipe(takeUntil(this._unsubscribeAll)).subscribe({
      next: () => {
        this.isLoading = false;
        this._changeDetectorRef.markForCheck();
      },
      error: () => {
        this.isLoading = false;
        this._changeDetectorRef.markForCheck();
      }
    });
  }

  /** The search box filters the loaded page on the client. */
  private applyQuickFilter(): void {
    const text = (this.searchInputControl.value || '').toLowerCase();
    const has = (value: any) => value !== null && value !== undefined && String(value).toLowerCase().includes(text);
    this.warehouses = !text ? this.allWarehouses : this.allWarehouses.filter(x =>
      has(x.warehouseCode) || has(x.warehouseName) || has(x.ownerName) || has(x.branchName) || has(x.statusDescription));
    this._changeDetectorRef.markForCheck();
  }
}
