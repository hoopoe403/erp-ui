import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { CustomerType, CustomerTypeList } from './customer-type.types';
import { ApiHelperService } from '../../../../../environments/api-helper.service';

/**
 * Customer types over erp-be's plain REST API (no {succeed, data} envelope): lists come back as
 * {customerTypes, page}, a saved/loaded type as itself, failures as HTTP errors with an RFC 7807 `detail`.
 */
@Injectable({
    providedIn: 'root'
})
export class CustomerTypeService {

    private url: string = 'configuration/customer/customerType/';
    private _customerTypes: BehaviorSubject<CustomerType[] | null> = new BehaviorSubject(null);

    constructor(private _httpClient: HttpClient) {
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Accessors
    // -----------------------------------------------------------------------------------------------------

    get customerTypes$(): Observable<CustomerType[]> {
        return this._customerTypes.asObservable();
    }

    disposeCustomerTypes$() {
        this._customerTypes.next([]);
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Public methods
    // -----------------------------------------------------------------------------------------------------

    getCustomerTypes(customerTypeInfo: any): Observable<CustomerTypeList> {
        return this._httpClient.post<CustomerTypeList>(ApiHelperService.BASE_URL + this.url + 'findByObj', customerTypeInfo).pipe(
            tap((list) => this._customerTypes.next(list.customerTypes))
        );
    }

    /** The customer type; 404 is a real HTTP error. */
    getCustomerType(id: number): Observable<CustomerType> {
        return this._httpClient.get<CustomerType>(ApiHelperService.BASE_URL + this.url + id);
    }

    getCustomerTypeInOnInit(customerTypeInfo: any): Observable<CustomerTypeList> {
        return this._httpClient.post<CustomerTypeList>(ApiHelperService.BASE_URL + this.url + 'findByObjInOnInit', customerTypeInfo).pipe(
            tap((list) => this._customerTypes.next(list.customerTypes))
        );
    }

    /** 201 with the stored type; a failure (duplicate code/name, ...) is an HTTP error with a `detail`. */
    create(customerType: CustomerType): Observable<CustomerType> {
        return this._httpClient.post<CustomerType>(ApiHelperService.BASE_URL + this.url + 'create', customerType);
    }

    edit(customerType: CustomerType): Observable<CustomerType> {
        return this._httpClient.post<CustomerType>(ApiHelperService.BASE_URL + this.url + 'edit', customerType);
    }

    statusEdit(customerType: any): Observable<CustomerType> {
        return this._httpClient.post<CustomerType>(ApiHelperService.BASE_URL + this.url + 'edit', customerType);
    }

    /** The readable text of a failed call - the RFC 7807 `detail`, or null when there is none. */
    static errorDetail(error: any): string | null {
        const detail = error && error.error && error.error.detail;
        return typeof detail === 'string' && detail ? detail : null;
    }
}
