import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { API, ApiErrorBody } from './models';

const CSRF_RETRIED = new HttpContextToken<boolean>(() => false);

// Dodaje token CSRF do POST/PATCH, ponawia raz żądanie odrzucone przez CSRF i obsługuje wygasłą sesję.
export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  const withCsrf = (request: HttpRequest<unknown>) => {
    const csrf = auth.csrfToken();
    const changesData = request.method !== 'GET' && request.method !== 'HEAD';
    return csrf && changesData && request.url.startsWith(API)
      ? request.clone({ setHeaders: { [csrf.headerName]: csrf.token } })
      : request;
  };

  return next(withCsrf(req)).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse)) {
        return throwError(() => error);
      }
      const code = (error.error as Partial<ApiErrorBody> | null)?.code;
      if (error.status === 403 && code === 'CSRF_ERROR' && !req.context.get(CSRF_RETRIED)) {
        // Serwer odrzucił żądanie przed zmianą danych, więc jedno ponowienie z nowym tokenem jest bezpieczne.
        const retry = req.clone({ context: req.context.set(CSRF_RETRIED, true) });
        return from(auth.refreshCsrf()).pipe(switchMap(() => next(withCsrf(retry))));
      }
      if (error.status === 401 && auth.loggedIn() && !req.url.endsWith('/auth/login')) {
        auth.expire(router.url);
      }
      return throwError(() => error);
    }),
  );
};
