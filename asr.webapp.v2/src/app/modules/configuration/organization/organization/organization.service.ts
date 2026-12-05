import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Organization, OrganizationList, OrganizationSearch } from 'app/modules/configuration/organization/organization/organization.types';
import { ApiHelperService } from '../../../../../environments/api-helper.service';

/**
 * erp-be's Organization API (/api/configuration/organization/organization). Plain HTTP semantics - no
 * `{succeed, message, data}` envelope: a successful call's body IS the resource, and a failure is an HTTP
 * error whose RFC 7807 `detail` holds the readable text (400 invalid, 404 not found, 409 duplicate code or
 * name, or a second beneficiary).
 */
@Injectable({
    providedIn: 'root'
})
export class OrganizationService {
    private _data: BehaviorSubject<OrganizationList | null> = new BehaviorSubject(null);

    private organizationUrl: string = 'configuration/organization/organization/';

    constructor(private _httpClient: HttpClient) {
    }

    get data$(): Observable<OrganizationList> {
        return this._data.asObservable();
    }

    getOrganizations(search: OrganizationSearch): Observable<OrganizationList> {
        return this._httpClient.post<OrganizationList>(ApiHelperService.BASE_URL + this.organizationUrl + 'findByObj', search);
    }

    /** 201 - emits the stored organization with its id (and generated code, when none was given). */
    create(organization: Organization): Observable<Organization> {
        return this._httpClient.post<Organization>(ApiHelperService.BASE_URL + this.organizationUrl + 'create', organization);
    }

    edit(organization: Organization): Observable<Organization> {
        return this._httpClient.post<Organization>(ApiHelperService.BASE_URL + this.organizationUrl + 'edit', organization);
    }

    /** 404 (no such organization) arrives as an HTTP error. */
    getOrganizationById(id: number): Observable<Organization> {
        return this._httpClient.get<Organization>(ApiHelperService.BASE_URL + this.organizationUrl + id);
    }

    /** The organization's logo image - fetched as a blob so the auth interceptor adds the JWT; 404 when it has none. */
    getLogo(orgId: number): Observable<Blob> {
        return this._httpClient.get(ApiHelperService.BASE_URL + this.organizationUrl + orgId + '/logo', { responseType: 'blob' });
    }

    /** Replaces the logo (a PNG or JPEG of at most 500 KB); emits the organization with its new logo path. */
    uploadLogo(orgId: number, file: File): Observable<Organization> {
        const form = new FormData();
        form.append('orgId', String(orgId));
        form.append('file', file);
        return this._httpClient.post<Organization>(ApiHelperService.BASE_URL + this.organizationUrl + 'uploadImage', form);
    }

    getData(): Observable<OrganizationList> {
        return this.getOrganizations({}).pipe(
            tap((response) => this._data.next(response))
        );
    }

    /** The readable text of a failed call - the RFC 7807 `detail`, or null when there is none. */
    static errorDetail(error: any): string | null {
        const detail = error && error.error && error.error.detail;
        return typeof detail === 'string' && detail ? detail : null;
    }
}
