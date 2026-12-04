export const API = '/api/v1';

export type Role = 'REPORTER' | 'TECHNICIAN' | 'ADMIN';

export const ROLE_LABELS: Record<Role, string> = {
  REPORTER: 'zgłaszający',
  TECHNICIAN: 'serwisant',
  ADMIN: 'administrator',
};

export interface SessionUser {
  id: number;
  login: string;
  displayName: string;
  role: Role;
}

export interface CsrfView {
  token: string;
  headerName: string;
}

export interface FieldError {
  field: string;
  message: string;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  fieldErrors: FieldError[];
  timestamp: string;
  path: string;
}
