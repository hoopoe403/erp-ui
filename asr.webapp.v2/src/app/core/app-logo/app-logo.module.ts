import { NgModule } from '@angular/core';
import { AppLogoDirective } from './app-logo.directive';

/** Import wherever the app shows its logo: `<img appLogo="...default...">`. */
@NgModule({
    declarations: [AppLogoDirective],
    exports: [AppLogoDirective]
})
export class AppLogoModule {
}
