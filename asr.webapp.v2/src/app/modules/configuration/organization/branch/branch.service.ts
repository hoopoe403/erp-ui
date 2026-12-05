import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiHelperService } from '../../../../../environments/api-helper.service';
import { Branch, BranchList, BranchSearch, BranchStatusOption, BRANCH_DEFAULT_STATUSES, OrganizationOption } from './branch.types';

/**
 * erp-be's Branch API (/api/configuration/organization/branch). Plain HTTP semantics - no
 * `{succeed, message, data}` envelope: a successful call's body IS the resource, and a failure is an HTTP
 * error whose RFC 7807 `detail` holds the readable text (400 invalid, 404 not found, 409 duplicate).
 */
@Injectable({
    providedIn: 'root'
})
export class BranchService {

    private url: string = 'configuration/organization/branch/';
    private organizationUrl: string = 'configuration/organization/organization/';

    constructor(private _httpClient: HttpClient) {
    }

    /** The first page (and the total) - the list page loads this once and filters on the client. */
    getBranchesOnInit(search: BranchSearch): Observable<BranchList> {
        return this._httpClient.post<BranchList>(ApiHelperService.BASE_URL + this.url + 'findByObjInOnInit', search);
    }

    getBranches(search: BranchSearch): Observable<BranchList> {
        return this._httpClient.post<BranchList>(ApiHelperService.BASE_URL + this.url + 'findByObj', search);
    }

    /** 404 (no such branch) arrives as an HTTP error. */
    getBranch(id: number): Observable<Branch> {
        return this._httpClient.get<Branch>(ApiHelperService.BASE_URL + this.url + id);
    }

    /** 201 - emits the stored branch with its id (and generated code, when none was given). */
    create(branch: Branch): Observable<Branch> {
        return this._httpClient.post<Branch>(ApiHelperService.BASE_URL + this.url + 'create', branch);
    }

    edit(branch: Branch): Observable<Branch> {
        return this._httpClient.post<Branch>(ApiHelperService.BASE_URL + this.url + 'edit', branch);
    }

    /** The statuses configured for TBL_BRANCH, or Active/Inactive while none are configured. */
    getStatuses(): Observable<BranchStatusOption[]> {
        return this._httpClient.get<BranchStatusOption[]>(ApiHelperService.BASE_URL + this.url + 'drp/statuses').pipe(
            map(statuses => statuses && statuses.length > 0 ? statuses : BRANCH_DEFAULT_STATUSES)
        );
    }

    /** The active organizations, for the Organization picker. */
    getOrganizations(): Observable<OrganizationOption[]> {
        return this._httpClient.get<OrganizationOption[]>(ApiHelperService.BASE_URL + this.organizationUrl + 'drp/list');
    }

    /** The readable text of a failed call - the RFC 7807 `detail`, or null when there is none. */
    static errorDetail(error: any): string | null {
        const detail = error && error.error && error.error.detail;
        return typeof detail === 'string' && detail ? detail : null;
    }
}
