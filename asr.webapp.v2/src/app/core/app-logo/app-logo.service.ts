import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { BehaviorSubject, Observable } from 'rxjs';
import { ApiHelperService } from '../../../environments/api-helper.service';

/**
 * The company logo, used everywhere the app shows its logo (layouts, sign-in pages, printed documents,
 * splash screen) through the `appLogo` directive: the beneficiary organization's logo from erp-be
 * (GET configuration/organization/organization/logo - public, so it works before sign-in).
 * <p>
 * Loaded once and shared as a blob: URL; emits null when there is no logo (404) or it can't be loaded,
 * and each place then shows its own default image. Call refresh() after a logo upload.
 */
@Injectable({
    providedIn: 'root'
})
export class AppLogoService {
    static readonly DEFAULT_LOGO = 'assets/images/logo/logo.svg';
    static readonly LOGO_PATH = 'configuration/organization/organization/logo';
    /** Read by the inline script in index.html, so the splash screen shows the company logo before Angular starts. */
    static readonly SPLASH_STORAGE_KEY = 'appLogoUrl';

    private _logoUrl: BehaviorSubject<SafeUrl | null> = new BehaviorSubject(null);
    private _objectUrl: string | null = null;

    constructor(private _httpClient: HttpClient, private _sanitizer: DomSanitizer) {
        this.refresh();
    }

    get logoUrl$(): Observable<SafeUrl | null> {
        return this._logoUrl.asObservable();
    }

    /** (Re)loads the logo - done once at start, and after a logo upload. */
    refresh(): void {
        const url = ApiHelperService.BASE_URL + AppLogoService.LOGO_PATH;
        this._httpClient.get(url, { responseType: 'blob' })
            .subscribe({
                next: (image) => {
                    this.rememberForSplash(url);
                    this.show(URL.createObjectURL(image));
                },
                error: () => {
                    this.rememberForSplash(null);
                    this.show(null);
                }
            });
    }

    private show(objectUrl: string | null): void {
        if (this._objectUrl) {
            URL.revokeObjectURL(this._objectUrl);
        }
        this._objectUrl = objectUrl;
        // Our own blob: URL of an image the server type-checked - Angular 13's sanitizer would otherwise mark it unsafe.
        this._logoUrl.next(objectUrl ? this._sanitizer.bypassSecurityTrustUrl(objectUrl) : null);
    }

    private rememberForSplash(url: string | null): void {
        try {
            if (url) {
                localStorage.setItem(AppLogoService.SPLASH_STORAGE_KEY, new URL(url, document.baseURI).href);
            } else {
                localStorage.removeItem(AppLogoService.SPLASH_STORAGE_KEY);
            }
        } catch (e) {
            // storage unavailable (private mode) - the splash just shows the default logo
        }
    }
}
