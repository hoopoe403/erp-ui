import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { CustomerService } from 'app/modules/configuration/customer/customer/customer.service';
import { Customer } from 'app/modules/configuration/customer/customer/customer.types';

/**
 * Customer picker for Sales Invoice. Unlike Vendor (Purchase Invoice's
 * counterpart - see vendor-lookup.service.ts), Customer is already a full,
 * real entity with its own code/name directly on it, so this needs no
 * owners-list-plus-Contractor merge - one call to the customer picker endpoint
 * (`CustomerService.getActiveCustomers`) is enough.
 */
@Injectable({
    providedIn: 'root'
})
export class CustomerLookupService {

    constructor(private _customerService: CustomerService) {
    }

    /** The active customers, by name. The new API keeps the legacy field names, so they serve as `Customer`. */
    getCustomers(): Observable<Customer[]> {
        return this._customerService.getActiveCustomers().pipe(
            map((rows: any[]) => (rows || []) as Customer[]),
            catchError(() => of([] as Customer[]))
        );
    }
}
