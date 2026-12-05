import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiHelperService } from '../../../../../environments/api-helper.service';
import { CustomerList, CustomerRecord, CustomerSearch, CustomerStatusOption, CUSTOMER_DEFAULT_STATUSES, Option } from './customer.model';

/**
 * erp-be's Customer API (/api/configuration/customer/customer). Plain HTTP semantics - no envelope: a successful call's
 * body IS the resource; a failure is an HTTP error whose RFC 7807 `detail` holds the readable text (400 invalid, 404 not
 * found, 409 duplicate or deactivating with an open balance). The pickers come from their own APIs.
 */
@Injectable({
    providedIn: 'root'
})
export class CustomerService {

    private url: string = 'configuration/customer/customer/';

    constructor(private _httpClient: HttpClient) {
    }

    getCustomersOnInit(search: CustomerSearch): Observable<CustomerList> {
        return this._httpClient.post<CustomerList>(ApiHelperService.BASE_URL + this.url + 'findByObjInOnInit', search);
    }

    getCustomers(search: CustomerSearch): Observable<CustomerList> {
        return this._httpClient.post<CustomerList>(ApiHelperService.BASE_URL + this.url + 'findByObj', search);
    }

    /** The active customers, by name - the customer picker of other screens. */
    getActiveCustomers(): Observable<CustomerRecord[]> {
        return this._httpClient.get<CustomerRecord[]>(ApiHelperService.BASE_URL + this.url + 'drp/list');
    }

    getCustomer(id: number): Observable<CustomerRecord> {
        return this._httpClient.get<CustomerRecord>(ApiHelperService.BASE_URL + this.url + id);
    }

    /** 201 - the stored customer with its id (and generated code, when none was given). */
    create(customer: CustomerRecord): Observable<CustomerRecord> {
        return this._httpClient.post<CustomerRecord>(ApiHelperService.BASE_URL + this.url + 'create', customer);
    }

    edit(customer: CustomerRecord): Observable<CustomerRecord> {
        return this._httpClient.post<CustomerRecord>(ApiHelperService.BASE_URL + this.url + 'edit', customer);
    }

    getStatuses(): Observable<CustomerStatusOption[]> {
        return this._httpClient.get<CustomerStatusOption[]>(ApiHelperService.BASE_URL + this.url + 'drp/statuses').pipe(
            map(statuses => statuses && statuses.length > 0 ? statuses : CUSTOMER_DEFAULT_STATUSES)
        );
    }

    getCustomerTypes(): Observable<Option[]> {
        return this.options('configuration/customer/customerType/drp/list', 'customerTypeId', 'customerTypeName');
    }

    getOrganizations(): Observable<Option[]> {
        return this.options('configuration/organization/organization/drp/list', 'organizationId', 'organizationName');
    }

    getBranches(organizationId: number): Observable<Option[]> {
        return this.options('configuration/organization/branch/drp/list/' + organizationId, 'branchId', 'branchName');
    }

    getCurrencies(): Observable<Option[]> {
        return this.options('financial/currency/drp/list', 'currencyId', 'currencyName');
    }

    getVatGroups(): Observable<Option[]> {
        return this.options('financial/vatGroup/drp/active', 'vatGroupId', 'vatGroupName');
    }

    getPaymentTypes(): Observable<Option[]> {
        return this.options('financial/paymentType/drp/active', 'paymentTypeId', 'paymentTypeName');
    }

    /** The readable text of a failed call - the RFC 7807 `detail`, or null when there is none. */
    static errorDetail(error: any): string | null {
        const detail = error && error.error && error.error.detail;
        return typeof detail === 'string' && detail ? detail : null;
    }

    private options(path: string, idField: string, nameField: string): Observable<Option[]> {
        return this._httpClient.get<any[]>(ApiHelperService.BASE_URL + path).pipe(
            map(rows => (rows || []).map(r => ({ id: r[idField], name: r[nameField] })))
        );
    }
}
