import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { AuthService } from './auth.service';
import { homeFor, roleGuard, safeReturnUrl } from './guards';
import { Role } from './models';

describe('nawigacja według roli', () => {
  const runGuard = (role: Role | null, allowed: Role[]) => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const auth = TestBed.inject(AuthService);
    auth.user.set(role ? { id: 1, login: 'konto', displayName: 'Konto', role } : null);
    return TestBed.runInInjectionContext(() =>
      roleGuard(...allowed)({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));
  };

  it('każda rola ma swój ekran startowy', () => {
    expect(homeFor('REPORTER')).toBe('/moje-zgloszenia');
    expect(homeFor('TECHNICIAN')).toBe('/kolejka');
    expect(homeFor('ADMIN')).toBe('/zgloszenia');
  });

  it('wpuszcza właściwą rolę', () => {
    expect(runGuard('TECHNICIAN', ['TECHNICIAN'])).toBe(true);
  });

  it('inną rolę przekierowuje na jej ekran startowy', () => {
    const result = runGuard('REPORTER', ['ADMIN']);
    expect(result instanceof UrlTree && result.toString()).toBe('/moje-zgloszenia');
  });

  it('niezalogowanego kieruje do logowania', () => {
    const result = runGuard(null, ['ADMIN']);
    expect(result instanceof UrlTree && result.toString()).toBe('/logowanie');
  });

  it('przyjmuje tylko wewnętrzny adres powrotu', () => {
    expect(safeReturnUrl('/kolejka')).toBe('/kolejka');
    expect(safeReturnUrl('//evil.example')).toBeNull();
    expect(safeReturnUrl('https://evil.example')).toBeNull();
    expect(safeReturnUrl('/logowanie')).toBeNull();
  });
});
