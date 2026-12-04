import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { Role } from './models';

// Ekran startowy każdej roli: moje zgłoszenia, kolejka albo wszystkie zgłoszenia.
export function homeFor(role: Role): string {
  const homes: Record<Role, string> = {
    REPORTER: '/moje-zgloszenia',
    TECHNICIAN: '/kolejka',
    ADMIN: '/zgloszenia',
  };
  return homes[role];
}

// Ograniczenia tras są wygodą interfejsu; dostęp do danych i tak sprawdza backend.
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.loggedIn() ? true : router.createUrlTree(['/logowanie'], { queryParams: { powrot: state.url } });
};

export const guestGuard: CanActivateFn = () => {
  const user = inject(AuthService).user();
  return user ? inject(Router).createUrlTree([homeFor(user.role)]) : true;
};

export const homeRedirect: CanActivateFn = () => {
  const user = inject(AuthService).user();
  return inject(Router).createUrlTree([user ? homeFor(user.role) : '/logowanie']);
};

export function roleGuard(...roles: Role[]): CanActivateFn {
  return () => {
    const user = inject(AuthService).user();
    const router = inject(Router);
    if (!user) {
      return router.createUrlTree(['/logowanie']);
    }
    return roles.includes(user.role) ? true : router.createUrlTree([homeFor(user.role)]);
  };
}

// Adres powrotu po zalogowaniu przyjmujemy tylko jako ścieżkę wewnątrz aplikacji.
export function safeReturnUrl(value: string | null | undefined): string | null {
  return value && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/logowanie') ? value : null;
}
