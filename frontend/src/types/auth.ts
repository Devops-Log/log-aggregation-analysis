export type UserRole = 'admin' | 'viewer';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export interface ProfileUpdatePayload {
  name?: string;
  avatarUrl?: string | null;
  currentPassword?: string;
  newPassword?: string;
}

export interface AuthResponse {
  success?: boolean;
  token: string;
  user: User;
}

export interface MeResponse {
  success?: boolean;
  user: User;
}

export interface ProfileUpdateResponse {
  success?: boolean;
  message?: string;
  user: User;
}

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface ApiErrorPayload {
  success?: false;
  message?: string;
  error?: string;
  errors?: ApiErrorDetail[];
}
