import { Routes } from '@angular/router';
import { authGuard, guestGuard, homeRedirect, roleGuard } from './core/guards';
import { LoginPage } from './pages/login.page';
import { NotFoundPage } from './pages/not-found.page';
import { Shell } from './pages/shell';
import { NewTicketPage } from './tickets/new-ticket.page';
import { TicketDetailsPage } from './tickets/ticket-details.page';
import { TicketListPage } from './tickets/ticket-list.page';

const SUFFIX = ' - System zgłoszeń serwisowych';

export const routes: Routes = [
  { path: 'logowanie', component: LoginPage, canActivate: [guestGuard], title: 'Logowanie' + SUFFIX },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', canActivate: [homeRedirect], children: [] },
      {
        path: 'moje-zgloszenia',
        component: TicketListPage,
        canActivate: [roleGuard('REPORTER')],
        title: 'Moje zgłoszenia' + SUFFIX,
        data: { mode: 'reporter' },
      },
      {
        path: 'nowe-zgloszenie',
        component: NewTicketPage,
        canActivate: [roleGuard('REPORTER')],
        title: 'Nowe zgłoszenie' + SUFFIX,
      },
      {
        path: 'kolejka',
        component: TicketListPage,
        canActivate: [roleGuard('TECHNICIAN')],
        title: 'Kolejka' + SUFFIX,
        data: { mode: 'technician' },
      },
      {
        path: 'zgloszenia',
        component: TicketListPage,
        canActivate: [roleGuard('ADMIN')],
        title: 'Wszystkie zgłoszenia' + SUFFIX,
        data: { mode: 'admin' },
      },
      { path: 'zgloszenie/:id', component: TicketDetailsPage, title: 'Zgłoszenie' + SUFFIX },
      { path: '**', component: NotFoundPage, title: 'Nie znaleziono' + SUFFIX },
    ],
  },
];
