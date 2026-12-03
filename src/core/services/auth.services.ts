import type { LocationQueryValue } from 'vue-router';

import type { GeographicDivisionTypeResponse } from '@/modules/catalogs/interfaces/geographic-division-type/geographic-division-type.response.interface';
import type { GeographicDivisionResponse } from '@/modules/catalogs/interfaces/geographic-division/geographic-division.response.interface';
import type { CountryResponse } from '@/modules/catalogs/interfaces/country.response.interface';
import type { RequestEmailChangeForm } from '@/modules/auth/interfaces/email-change.interface';
import type { ActiveSessionItem } from '@/modules/auth/interfaces/session.interface';

import type { HttpClientRequestConfig } from '../interfaces/httpClient.interface';
import { httpClient } from '../utils/httpClient';
import type { ApiResponseGeneric } from './interfaces/apiResponseGeneric.interface';
import type { Country } from './interfaces/auth/country.interface';
import type { DocumentType } from './interfaces/auth/documentType.interface';
import type { Gender } from './interfaces/auth/gender.interface';
import type { MaritalStatus } from './interfaces/auth/maritalStatus.interface';
import type {
  ApiResponseMenu,
  MenuResponseData,
} from './interfaces/auth/apiResponseMenu.interface';
import type { Login } from './interfaces/auth/login.interface';
import type { ApiResponseLogin } from './interfaces/auth/apiResponseLogin.interface';
import type { ApiResponseLogout } from './interfaces/auth/apiResponseLogout.interface';
import type { ProfileDetails } from './interfaces/auth/profileDetails.interface';
import type { ApiResponseGenericSingle } from './interfaces/apiResponseGenericSingle.interface';
import type { ApiPostResponse } from './apiPostResponse.interface';

export interface AuthGeoDivisionsQueryParams {
  page?: number;
  per_page?: number;
  filter?: string;
  active?: boolean;
  id_country?: string;
  id_parent?: string;
  id_type?: string;
  level?: number;
}

export interface AuthGeoDivisionTypesQueryParams {
  page?: number;
  per_page?: number;
  filter?: string;
  active?: boolean;
  id_country?: string;
}

export interface PublicGeoDivisionsQueryParams {
  id_country?: string;
  level?: number;
}

const isAllowedVerifyEmailUrl = (url: string): boolean => {
  const trimmed = url.trim().replace(/^\/+/, '');
  if (
    trimmed === 'auth/verify-email' ||
    trimmed === 'api/v1/auth/verify-email'
  ) {
    return true;
  }
  try {
    const parsed = new URL(url);
    return parsed.pathname.endsWith('/auth/verify-email');
  } catch {
    return false;
  }
};

const getMaritalStatus = async (): Promise<
  ApiResponseGeneric<MaritalStatus>
> => {
  const response = await httpClient.get<ApiResponseGeneric<MaritalStatus>>(
    'catalogs/marital-statuses',
  );

  return response.data;
};

const getGenders = async (): Promise<ApiResponseGeneric<Gender>> => {
  const response = await httpClient.get<ApiResponseGeneric<Gender>>(
    'catalogs/genders',
    { page: 1, per_page: 100 },
  );
  return response.data;
};

const getCountriesNationalities = async (): Promise<
  ApiResponseGeneric<Country>
> => {
  const response =
    await httpClient.get<ApiResponseGeneric<Country>>('catalogs/countries');
  return response.data;
};

const getPublicCountries = async (
  config?: HttpClientRequestConfig,
): Promise<ApiResponseGenericSingle<CountryResponse[]>> => {
  const response = await httpClient.get<
    ApiResponseGenericSingle<CountryResponse[]>
  >('catalogs/countries/public', undefined, config);
  return response.data;
};

const getPublicGeographicDivisions = async (
  params: PublicGeoDivisionsQueryParams,
  config?: HttpClientRequestConfig,
): Promise<ApiResponseGenericSingle<GeographicDivisionResponse[]>> => {
  const response = await httpClient.get<
    ApiResponseGenericSingle<GeographicDivisionResponse[]>
  >('catalogs/geographic-divisions/public', params, config);
  return response.data;
};

const getGeographicalDivisions = async (
  params?: AuthGeoDivisionsQueryParams,
): Promise<ApiResponseGeneric<GeographicDivisionResponse>> => {
  const response = await httpClient.get<
    ApiResponseGeneric<GeographicDivisionResponse>
  >('catalogs/geographic-divisions', params);
  return response.data;
};

const getGeographicalDivisionsTypes = async (
  params: AuthGeoDivisionTypesQueryParams,
): Promise<ApiResponseGeneric<GeographicDivisionTypeResponse>> => {
  const response = await httpClient.get<
    ApiResponseGeneric<GeographicDivisionTypeResponse>
  >('catalogs/geographic-division-types', params);
  return response.data;
};

const getDocumentTypes = async (): Promise<
  ApiResponseGeneric<DocumentType>
> => {
  const response = await httpClient.get<ApiResponseGeneric<DocumentType>>(
    'profile/document-types',
  );
  return response.data;
};

const signUp = async (data: FormData) => {
  const response = await httpClient.post<ApiPostResponse<null>>(
    'auth/sign-up',
    data,
  );
  return response;
};

const login = async (data: Login): Promise<ApiResponseLogin> => {
  const response = await httpClient.post<ApiResponseLogin>('auth/login', data);
  return response.data;
};

const logout = async (): Promise<ApiResponseLogout> => {
  const response = await httpClient.post<ApiResponseLogout>('auth/logout');
  return response.data;
};

const verifyEmail = async (
  id: string,
  token: string,
  url?: LocationQueryValue | LocationQueryValue[],
) => {
  if (url !== undefined && url !== null) {
    const candidate = Array.isArray(url)
      ? url.find((value): value is string => typeof value === 'string') || ''
      : String(url);
    if (candidate && !isAllowedVerifyEmailUrl(candidate)) {
      throw new Error('URL de verificación de correo inválida');
    }
  }
  return httpClient.get<ApiPostResponse<null>>('auth/verify-email', {
    id,
    token,
  });
};

const getMenu = async (): Promise<ApiResponseMenu<MenuResponseData>> => {
  const response =
    await httpClient.get<ApiResponseMenu<MenuResponseData>>('security/menus');
  return response.data;
};

const getProfileDetails = async (
  idUser: string,
): Promise<ApiResponseGenericSingle<ProfileDetails>> => {
  const response = await httpClient.get<
    ApiResponseGenericSingle<ProfileDetails>
  >(`profile/people/detail/${idUser}`);
  return response.data;
};

const updateProfile = async (
  id: string,
  data: FormData,
): Promise<ApiResponseGenericSingle<null>> => {
  const response = await httpClient.put<ApiResponseGenericSingle<null>>(
    `auth/update-profile/${id}`,
    data,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    },
  );
  return response.data;
};

const generateLinkResetPassword = async (
  email: string,
  turnstileToken?: string,
): Promise<ApiPostResponse<null>> => {
  const payload = turnstileToken
    ? { email, turnstile_token: turnstileToken }
    : { email };
  const response = await httpClient.post<ApiPostResponse<null>>(
    'auth/forgot-password',
    payload,
  );
  return response.data;
};

const resetPassword = async (
  data: { password: string },
  params: { id: string; token: string },
): Promise<ApiPostResponse<null>> => {
  const response = await httpClient.put<ApiPostResponse<null>>(
    'auth/reset-password',
    { ...data, ...params },
  );
  return response.data;
};

const requestEmailChange = async (
  data: RequestEmailChangeForm,
): Promise<ApiPostResponse<null>> => {
  const response = await httpClient.post<ApiPostResponse<null>>(
    'auth/change-email/request',
    data,
    { skipGlobalAlert: true },
  );
  return response.data;
};

const confirmEmailChange = async (
  id: string,
  token: string,
): Promise<ApiPostResponse<null>> => {
  const response = await httpClient.get<ApiPostResponse<null>>(
    'auth/change-email/confirm',
    { id, token },
    { skipGlobalAlert: true },
  );
  return response.data;
};

const getSessions = async (): Promise<
  ApiResponseGenericSingle<ActiveSessionItem[]>
> => {
  const response =
    await httpClient.get<ApiResponseGenericSingle<ActiveSessionItem[]>>(
      'auth/sessions',
    );
  return response.data;
};

const revokeSession = async (
  sessionId: string,
): Promise<ApiPostResponse<null>> => {
  const response = await httpClient.delete<ApiPostResponse<null>>(
    `auth/sessions/${sessionId}`,
  );
  return response.data;
};

const revokeAllSessions = async (): Promise<ApiPostResponse<null>> => {
  const response =
    await httpClient.delete<ApiPostResponse<null>>('auth/sessions');
  return response.data;
};

export default {
  getMaritalStatus,
  getGenders,
  getCountriesNationalities,
  getPublicCountries,
  getPublicGeographicDivisions,
  getDocumentTypes,
  signUp,
  verifyEmail,
  getMenu,
  login,
  logout,
  getGeographicalDivisions,
  getGeographicalDivisionsTypes,
  getProfileDetails,
  updateProfile,
  generateLinkResetPassword,
  resetPassword,
  requestEmailChange,
  confirmEmailChange,
  getSessions,
  revokeSession,
  revokeAllSessions,
};
