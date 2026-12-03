// composables/useAuth.ts
import { computed, nextTick, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useForm } from 'vee-validate';
import * as yup from 'yup';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';

import { emailFormat, passwordValidation } from '@/core/utils/validationRules';
import { useAlertStore, useLoaderStore } from '@/core/store';
import authServices from '@/core/services/auth.services';
import { sanitizedValueInput } from '@/core/utils/inputTextValidations';
import { useAuthStore } from '@/core/store/useAuthStore';
import { CreateDateFromFormat, FormatDate } from '@/core/utils/dates';
import type { PrimeVueFile } from '@/types/PrimeVueFile';
import type { DocumentType } from '@/core/services/interfaces/auth/documentType.interface';
import type { Gender } from '@/core/services/interfaces/auth/gender.interface';
import type { MaritalStatus } from '@/core/services/interfaces/auth/maritalStatus.interface';
import type { Country } from '@/core/services/interfaces/auth/country.interface';
import type { GeographicDivisionTypeResponse } from '@/modules/catalogs/interfaces/geographic-division-type/geographic-division-type.response.interface';
import type { GeographicDivisionResponse } from '@/modules/catalogs/interfaces/geographic-division/geographic-division.response.interface';
import { createQueryKeys } from '@/core/utils/queryKeys';

import type { DocumentTypeObject } from '../interfaces/documentType.interface';
import type { NationalitiesArray } from '../interfaces/nationalitiesArray.interface';

export const authProfileKeys = createQueryKeys('auth-profile');
export const authNationalitiesKeys = createQueryKeys('auth-nationalities');
export const authDocumentTypesKeys = createQueryKeys('auth-document-types');
export const authGendersKeys = createQueryKeys('auth-genders');
export const authMaritalStatusKeys = createQueryKeys('auth-marital-status');

export function useAuth() {
  const queryClient = useQueryClient();
  const authStore = useAuthStore();
  const { userInfo, setProfileImg } = authStore;
  const { startLoading, finishLoading } = useLoaderStore();
  const alert = useAlertStore();
  const router = useRouter();
  const isLoggingOut = ref(false);
  const error = ref<string | null>(null);

  const form = useForm({
    validationSchema: yup.object({
      email: emailFormat(undefined, true, undefined),
      password: passwordValidation().optional(),
      firstName: yup
        .string()
        .optional()
        .min(3, 'El nombre debe tener al menos 3 caracteres')
        .matches(/^[a-zA-ZáÁéÉíÍóÓúÚñÑ ]*$/, 'No caracteres invalidos')
        .transform(
          value => value?.replace(/[^a-zA-ZáÁéÉíÍóÓúÚñÑ ]/g, '') || '',
        ),
      middleName: yup
        .string()
        .optional()
        .min(3, 'El segundo nombre debe tener al menos 3 caracteres'),
      lastName: yup
        .string()
        .optional()
        .matches(/^[a-zA-ZáÁéÉíÍóÓúÚñÑ ]*$/, 'No caracteres invalidos')
        .min(3, 'El apellido debe tener al menos 3 caracteres'),
      birthDate: yup
        .string()
        .optional()
        .test('is-date', 'Formato inválido, usa DD/MM/YYYY', value => {
          if (!value) return true;
          const parsed = CreateDateFromFormat(value, 'DD/MM/YYYY');
          return parsed instanceof Date;
        }),
      gender: yup.string().optional(),
      maritalStatus: yup.string().optional(),
      phoneNumber: yup
        .string()
        .optional()
        .max(15, 'El teléfono debe tener máximo 15 caracteres'),
      status: yup.string().optional(),
      nationalities: yup.array<NationalitiesArray>().optional(),
      file_img: yup
        .mixed<PrimeVueFile[]>()
        .optional()
        .test(
          'fileSize',
          'El tamaño de la imagen es muy grande (máx 5MB)',
          value => {
            if (!Array.isArray(value) || value.length === 0) return true;
            return value.every(file => file.size <= 5 * 1024 * 1024);
          },
        )
        .test(
          'fileType',
          'Formato no permitido (JPEG, PNG, GIF o WEBP)',
          value => {
            if (!Array.isArray(value) || value.length === 0) return true;
            return value.every(file =>
              ['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(
                file.type,
              ),
            );
          },
        ),
      street: yup.string().optional().min(3),
      streetNumber: yup.string().optional().min(1),
      neighborhood: yup.string().optional().min(3),
      geographic_divisions: yup
        .object({
          id: yup.string(),
        })
        .optional()
        .nullable(),
      houseNumber: yup.string().optional().min(1),
      block: yup
        .string()
        .optional()
        .min(1, 'El campo del block debe tener al menos 1 caracter'),
      pathway: yup.string().optional().min(1),
      current: yup.boolean().optional(),
      //personal document info
      documentType: yup.object<DocumentTypeObject>().optional().nullable(),
      documentNumber: yup.string().optional().nullable(),
      //user info
      userName: yup.string().optional(),
      country: yup
        .object({
          id: yup.string().optional(),
        })
        .optional()
        .nullable(),
      geographic_divisions_type: yup
        .object({
          id: yup.string().optional().nullable(),
        })
        .optional()
        .nullable(),
    }),
  });

  const [email, emailAttrs] = form.defineField('email');
  const [password, passwordAttrs] = form.defineField('password');
  const [firstName, firstNameAttrs] = form.defineField('firstName');
  const [middleName, middleNameAttrs] = form.defineField('middleName');
  const [lastName, lastNameAttrs] = form.defineField('lastName');
  const [birthDate, birthDateAttrs] = form.defineField('birthDate');
  const [gender, genderAttrs] = form.defineField('gender');
  const [maritalStatus, maritalStatusAttrs] = form.defineField('maritalStatus');
  const [phoneNumber, phoneNumberAttrs] = form.defineField('phoneNumber');
  const [status, statusAttrs] = form.defineField('status');
  const [nationalities, nationalitiesAttrs] = form.defineField('nationalities');
  const [file_img, fileImgAttrs] = form.defineField('file_img');
  const [street, streetAttrs] = form.defineField('street');
  const [streetNumber, streetNumberAttrs] = form.defineField('streetNumber');
  const [neighborhood, neighborhoodAttrs] = form.defineField('neighborhood');
  const [geographic_divisions, geographicDivisionsAttrs] = form.defineField(
    'geographic_divisions',
  );
  const [houseNumber, houseNumberAttrs] = form.defineField('houseNumber');
  const [block, blockAttrs] = form.defineField('block');
  const [pathway, pathwayAttrs] = form.defineField('pathway');
  const [current, currentAttrs] = form.defineField('current');
  const [documentType, documentTypeAttrs] = form.defineField('documentType');
  const [documentNumber, documentNumberAttrs] =
    form.defineField('documentNumber');
  const [userName, userNameAttrs] = form.defineField('userName');
  const [country, countryAttrs] = form.defineField('country');
  const [geographic_divisions_type, geographicDivisionTypesAttrs] =
    form.defineField('geographic_divisions_type');

  const geographicDivisionsOptions = ref<GeographicDivisionResponse[]>([]);
  const geographicDivisionsTypesOptions = ref<GeographicDivisionTypeResponse[]>(
    [],
  );
  const documentTypeId = ref<string>('');
  const editMode = ref<boolean>(false);
  const idPeople = ref<string>('');
  const idAddress = ref<string>('');
  const idDocument = ref<string>('');

  const isUserAuthenticated = computed(
    () =>
      !!(
        userInfo &&
        typeof userInfo === 'object' &&
        'id' in userInfo &&
        userInfo.id
      ),
  );

  // Queries cacheadas con TanStack Query para combos de soporte
  const { data: nationalitiesData, refetch: refetchNationalities } = useQuery({
    queryKey: computed(() => authNationalitiesKeys.all),
    queryFn: async () => {
      const response = await authServices.getCountriesNationalities();
      if (response.statusCode === 200) {
        return response.data.data;
      }
      return [];
    },
    enabled: isUserAuthenticated,
    staleTime: 1000 * 60 * 30,
  });

  const nationalitiesOptions = computed<Country[]>(
    () => nationalitiesData.value ?? [],
  );

  const countriesOptions = computed<Country[]>(
    () => nationalitiesData.value ?? [],
  );

  const { data: documentTypesData, refetch: refetchDocumentTypes } = useQuery({
    queryKey: computed(() => authDocumentTypesKeys.all),
    queryFn: async () => {
      const response = await authServices.getDocumentTypes();
      if (response.statusCode === 200) {
        return response.data.data.map((item: DocumentType) => ({
          active: item.active,
          id: item.id,
          name: item.name,
          description: item.description,
          mask: item.mask,
        }));
      }
      return [];
    },
    enabled: isUserAuthenticated,
    staleTime: 1000 * 60 * 30,
  });

  const documentTypesOptions = computed<DocumentType[]>(
    () => documentTypesData.value ?? [],
  );

  const { data: gendersData, refetch: refetchGenders } = useQuery({
    queryKey: computed(() => authGendersKeys.all),
    queryFn: async () => {
      const response = await authServices.getGenders();
      if (response.statusCode === 200) {
        return response.data.data;
      }
      return [];
    },
    enabled: isUserAuthenticated,
    staleTime: 1000 * 60 * 30,
  });

  const gendersOptions = computed<Gender[]>(() => gendersData.value ?? []);

  const { data: maritalStatusData, refetch: refetchMaritalStatus } = useQuery({
    queryKey: computed(() => authMaritalStatusKeys.all),
    queryFn: async () => {
      const response = await authServices.getMaritalStatus();
      if (response.statusCode === 200) {
        return response.data.data;
      }
      return [];
    },
    enabled: isUserAuthenticated,
    staleTime: 1000 * 60 * 30,
  });

  const maritalStatusesOptions = computed<MaritalStatus[]>(
    () => maritalStatusData.value ?? [],
  );

  // Query de Perfil de Usuario cacheada
  const {
    data: profileDetailsData,
    isPending: isProfilePending,
    refetch: refetchProfile,
  } = useQuery({
    queryKey: computed(() =>
      authProfileKeys.detail(
        userInfo && typeof userInfo === 'object' && 'id' in userInfo
          ? (userInfo.id as string)
          : '',
      ),
    ),
    queryFn: async () => {
      if (userInfo && typeof userInfo === 'object' && 'id' in userInfo) {
        const idUser = userInfo.id;
        const response = await authServices.getProfileDetails(idUser);
        if (response.statusCode === 200) {
          return response.data;
        }
      }
      return null;
    },
    enabled: isUserAuthenticated,
    staleTime: 1000 * 60 * 10,
  });

  watch(
    () => profileDetailsData.value,
    details => {
      if (details) {
        email.value = details.email;
        userName.value = details.user_name;
        firstName.value = details.first_name;
        middleName.value = details.middle_name;
        lastName.value = details.last_name;
        maritalStatus.value = details.id_marital_status;
        birthDate.value = FormatDate(details.birth_date ?? '', 'DD/MM/YYYY');
        nationalities.value = details.nationalities ?? [];
        gender.value = details.id_gender;
        phoneNumber.value = details.phone_number;
        status.value = details.id_status;
        documentType.value = details.document_type;
        documentTypeId.value = details.document_type?.id ?? '';
        documentNumber.value = details.document?.document_number ?? '';
        country.value = details.country || null;
        geographic_divisions_type.value =
          details.geographic_division_type || null;
        geographic_divisions.value = details.geographic_division || null;
        street.value = details.street;
        streetNumber.value = details.street_number;
        houseNumber.value = details.house_number;
        neighborhood.value = details.neighborhood;
        block.value = details.block;
        pathway.value = details.pathway;
        current.value = details.current ?? false;
        idPeople.value = details.id_people || '';
        idAddress.value = details.id_address || '';
        idDocument.value = details.document?.id || '';
        setProfileImg(details.profile_img ?? null);
      }
    },
    { immediate: true },
  );

  const getNationalities = async () => {
    const res = await refetchNationalities();
    return res.data || [];
  };

  const getDocumentTypes = async () => {
    const res = await refetchDocumentTypes();
    return res.data || [];
  };

  const getGenders = async () => {
    const res = await refetchGenders();
    return res.data || [];
  };

  const getMaritalStatuses = async () => {
    const res = await refetchMaritalStatus();
    return res.data || [];
  };

  const getDetailsProfile = async () => {
    const res = await refetchProfile();
    return res.data;
  };

  const getGeographicalDivisions = async (params: string) => {
    try {
      const response = await authServices.getGeographicalDivisions({
        id_type: params,
      });
      if (response.statusCode === 200) {
        geographicDivisionsOptions.value = response.data.data;
      }
    } catch (err) {
      console.error('Error al obtener las divisiones geográficas:', err);
    }
  };

  const getGeographicalDivisionsTypes = async (params: string) => {
    try {
      const response = await authServices.getGeographicalDivisionsTypes({
        id_country: params,
      });
      if (response.statusCode === 200) {
        geographicDivisionsTypesOptions.value = response.data.data;
      }
    } catch (err) {
      console.error(
        'Error al obtener los tipos de divisiones geográficas:',
        err,
      );
    }
  };

  // Mutaciones TanStack Query para Registro y Actualización de Perfil
  const registerMutation = useMutation({
    mutationFn: async (data: {
      email: string;
      password: string;
      turnstile_token?: string;
    }) => {
      const formRegister = new FormData();
      formRegister.append('email', data.email);
      formRegister.append('password', data.password);
      if (data.turnstile_token) {
        formRegister.append('turnstile_token', data.turnstile_token);
      }
      return authServices.signUp(formRegister);
    },
    onSuccess: response => {
      if (response.status === 201) {
        alert.showAlert({
          type: 'success',
          title: 'Registro exitoso',
          content: 'El usuario ha sido registrado correctamente',
        });
        router.push('/login');
      } else {
        let errorMsg = 'No se pudo registrar el usuario';
        if (
          response.data &&
          typeof response.data === 'object' &&
          'message' in response.data &&
          typeof response.data.message === 'string' &&
          response.data.message
        ) {
          errorMsg = response.data.message;
        }
        alert.showAlert({
          type: 'error',
          title: 'Error en el registro',
          content: errorMsg,
        });
      }
    },
    onError: err => {
      console.error(err);
      alert.showAlert({
        type: 'error',
        title: `Error en el registro del usuario`,
        content: 'Ocurrió un error al momento del registro del usuario',
      });
    },
  });

  const updateProfileMutation = useMutation({
    mutationFn: async ({ id, formData }: { id: string; formData: FormData }) =>
      authServices.updateProfile(id, formData),
    onSuccess: response => {
      if (response.statusCode === 200) {
        queryClient.invalidateQueries({ queryKey: authProfileKeys.all });
        alert.showAlert({
          type: 'success',
          title: 'Perfil actualizado',
          content: 'El perfil se actualizó correctamente',
        });
        editMode.value = false;
      }
    },
    onError: (err: unknown) => {
      console.error('Error al actualizar el perfil:', err);
      const message =
        typeof err === 'object' &&
        err !== null &&
        'message' in err &&
        typeof err.message === 'string' &&
        err.message
          ? err.message
          : err instanceof Error && err.message
            ? err.message
            : 'Error al actualizar el perfil';
      alert.showAlert({
        type: 'error',
        title: 'Error',
        content: message,
      });
    },
  });

  const isLoading = computed(
    () =>
      registerMutation.isPending.value || updateProfileMutation.isPending.value,
  );

  const registerUser = async (data: {
    email: string;
    password: string;
    turnstile_token?: string;
  }) => {
    try {
      await registerMutation.mutateAsync(data);
    } catch {
      // Manejado en onError
    }
  };

  const logout = async () => {
    isLoggingOut.value = true;
    try {
      await authServices.logout().catch(() => {
        console.warn('No se pudo notificar al servidor sobre el logout');
      });
    } catch (err) {
      console.error('Error durante logout:', err);
    } finally {
      authStore.closeSession();
      queryClient.clear();
      isLoggingOut.value = false;
      await router.replace({ name: 'login' });
    }
  };

  // Helpers basados en el store en memoria (los tokens ya no se guardan en
  // localStorage; el refresh token es una cookie HttpOnly inaccesible a JS).
  const isAuthenticated = (): boolean => authStore.validSession();

  const getCurrentUser = () => authStore.userInfo;

  const getToken = () => authStore.tokenInfo;

  const getAuthHeader = () => {
    const token = authStore.tokenInfo;
    const tokenType = authStore.tokenTypeInfo || 'Bearer';
    return token ? `${tokenType} ${token}` : null;
  };

  const validationInputEmail = (
    value: string,
    input: string,
    regex: RegExp = /[^a-zA-Z0-9._%+\-@]/g,
  ) => {
    const sanitizedValue = sanitizedValueInput(value, regex);
    nextTick(() => {
      form?.setFieldValue(input, sanitizedValue);
    });
  };

  const validationInputAlphanumeric = (
    value: string,
    input: string,
    regex: RegExp = /[^a-zA-ZáÁéÉíÍóÓúÚñÑ@.0-9 ]/g,
  ) => {
    const sanitizedValue = sanitizedValueInput(value, regex);
    nextTick(() => {
      form?.setFieldValue(input, sanitizedValue);
    });
  };

  const validationInputPassword = (
    value: string,
    input: string,
    regex: RegExp = /[^a-zA-ZáÁéÉíÍóÓúÚñÑ@.0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]*$/,
  ) => {
    const sanitizedValue: string | undefined = sanitizedValueInput(
      value,
      regex,
    );
    nextTick(() => {
      form?.setFieldValue(input, sanitizedValue);
    });
  };

  const updateProfile = form.handleSubmit(async values => {
    try {
      startLoading();
      if (!userInfo || typeof userInfo !== 'object' || !('id' in userInfo)) {
        throw new Error('User info is missing');
      }
      const formData = new FormData();
      formData.append('id_people', idPeople.value);
      formData.append('id_address', idAddress.value);
      formData.append('id_document', idDocument.value);
      formData.append('first_name', values.firstName || '');
      formData.append('middle_name', values.middleName || '');
      formData.append('last_name', values.lastName || '');
      if (values.birthDate) {
        const parsed = CreateDateFromFormat(values.birthDate, 'DD/MM/YYYY');
        if (parsed instanceof Date) {
          formData.append('birthdate', parsed.toISOString().split('T')[0]);
        }
      }
      formData.append('email', values.email || '');
      formData.append('id_gender', values.gender || '');
      formData.append('id_marital_status', values.maritalStatus || '');
      formData.append('phone', values.phoneNumber || '');
      formData.append('id_status', values.status?.toString() || '');
      formData.append('user_name', values.userName || '');
      formData.append('street', values.street || '');
      formData.append('street_number', values.streetNumber || '');
      formData.append('neighborhood', values.neighborhood || '');
      formData.append(
        'id_geographic_division',
        values.geographic_divisions?.id || '',
      );
      formData.append('house_number', values.houseNumber || '');
      formData.append('block', values.block || '');
      formData.append('pathway', values.pathway || '');
      formData.append('current', String(values.current === true));
      formData.append('active_address', 'true');
      formData.append(
        'id_type_document',
        values.documentType?.id || documentTypeId.value || '',
      );
      formData.append('document_number', values.documentNumber || '');
      formData.append('description', 'Documento principal');
      formData.append('active', 'true');

      if (values.nationalities && values.nationalities.length > 0) {
        values.nationalities.forEach((nat: NationalitiesArray | string) => {
          formData.append(
            'nationalities[]',
            typeof nat === 'string' ? nat : nat.id,
          );
        });
      }

      if (values.file_img && values.file_img.length > 0) {
        const selectedFile = values.file_img[0];
        if (selectedFile instanceof Blob) {
          formData.append('file_img', selectedFile);
        }
      }

      await updateProfileMutation.mutateAsync({
        id: userInfo.id,
        formData,
      });
    } catch (err: unknown) {
      console.error('Error al actualizar el perfil:', err);
    } finally {
      finishLoading();
    }
  });

  return {
    ...form,
    logout,
    isLoggingOut,
    isAuthenticated,
    getCurrentUser,
    getToken,
    getAuthHeader,
    isLoading,
    error,
    registerUser,
    validationInputAlphanumeric,
    validationInputEmail,
    validationInputPassword,
    getNationalities,
    getDocumentTypes,
    getGenders,
    getMaritalStatuses,
    getGeographicalDivisions,
    getGeographicalDivisionsTypes,
    startLoading,
    finishLoading,
    getDetailsProfile,
    email,
    emailAttrs,
    password,
    passwordAttrs,
    firstName,
    firstNameAttrs,
    middleName,
    middleNameAttrs,
    lastName,
    lastNameAttrs,
    birthDate,
    birthDateAttrs,
    gender,
    genderAttrs,
    maritalStatus,
    maritalStatusAttrs,
    phoneNumber,
    phoneNumberAttrs,
    status,
    statusAttrs,
    nationalities,
    nationalitiesAttrs,
    file_img,
    fileImgAttrs,
    street,
    streetAttrs,
    streetNumber,
    streetNumberAttrs,
    neighborhood,
    neighborhoodAttrs,
    geographic_divisions,
    geographicDivisionsAttrs,
    houseNumber,
    houseNumberAttrs,
    block,
    blockAttrs,
    pathway,
    pathwayAttrs,
    current,
    currentAttrs,
    documentType,
    documentTypeAttrs,
    documentNumber,
    documentNumberAttrs,
    userName,
    userNameAttrs,
    country,
    countryAttrs,
    geographic_divisions_type,
    geographicDivisionTypesAttrs,
    documentTypeId,
    nationalitiesOptions,
    documentTypesOptions,
    gendersOptions,
    maritalStatusesOptions,
    countriesOptions,
    geographicDivisionsOptions,
    geographicDivisionsTypesOptions,
    form,
    editMode,
    updateProfile,
    idPeople,
    idAddress,
    idDocument,
    isProfilePending,
    registerMutation,
    updateProfileMutation,
  };
}

export default useAuth;
