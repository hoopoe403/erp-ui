import { Directive, HostBinding, HostListener, Input, OnDestroy, OnInit } from '@angular/core';
import { SafeUrl } from '@angular/platform-browser';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AppLogoService } from './app-logo.service';

/**
 * `<img appLogo="assets/images/logo/logo.svg">` - shows the company logo (see AppLogoService), or the
 * given default image when there is none. The image keeps its proportions inside whatever box it's in.
 */
@Directive({
    selector: 'img[appLogo]'
})
export class AppLogoDirective implements OnInit, OnDestroy {
    /** The image shown when the company has no logo. */
    @Input('appLogo') fallback: string;

    @HostBinding('src') src: SafeUrl | string;
    @HostBinding('class.object-contain') readonly contain = true;

    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(private _appLogoService: AppLogoService) {
    }

    ngOnInit(): void {
        this._appLogoService.logoUrl$
            .pipe(takeUntil(this._unsubscribeAll))
            .subscribe((logo) => this.src = logo || this.defaultLogo);
    }

    /** A logo that fails to load (e.g. removed on the server) falls back to the default image. */
    @HostListener('error')
    onError(): void {
        if (this.src !== this.defaultLogo) {
            this.src = this.defaultLogo;
        }
    }

    ngOnDestroy(): void {
        this._unsubscribeAll.next(null);
        this._unsubscribeAll.complete();
    }

    private get defaultLogo(): string {
        return this.fallback || AppLogoService.DEFAULT_LOGO;
    }
}
