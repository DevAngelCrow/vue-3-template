import { computed, type Ref } from 'vue';
import { useQuery } from '@tanstack/vue-query';

import authServices from '@/core/services/auth.services';
import type { CountryResponse } from '@/modules/catalogs/interfaces/country.response.interface';
import type { GeographicDivisionResponse } from '@/modules/catalogs/interfaces/geographic-division/geographic-division.response.interface';

export interface UsePublicGeoCatalogsOptions {
  divisionLevel?: number;
  skipGlobalAlert?: boolean;
}

const THIRTY_MINUTES_MS = 1000 * 60 * 30;

/**
 * Consume los catálogos geográficos @Public() del backend (países y divisiones)
 * utilizando TanStack Query con caché de 30 minutos y carga condicional por país.
 */
export function usePublicGeoCatalogs(
  selectedCountryId?: Ref<string | undefined>,
  options: UsePublicGeoCatalogsOptions = {},
) {
  const skipGlobalAlert = options.skipGlobalAlert ?? true;
  const divisionLevel = options.divisionLevel ?? 1;

  const countriesQuery = useQuery<CountryResponse[]>({
    queryKey: ['public-catalogs', 'countries'],
    queryFn: async () => {
      const res = await authServices.getPublicCountries({ skipGlobalAlert });
      return res.data || [];
    },
    staleTime: THIRTY_MINUTES_MS,
    retry: false,
  });

  const divisionsQuery = useQuery<GeographicDivisionResponse[]>({
    queryKey: [
      'public-catalogs',
      'geographic-divisions',
      selectedCountryId,
      divisionLevel,
    ],
    queryFn: async () => {
      if (!selectedCountryId?.value) return [];
      const res = await authServices.getPublicGeographicDivisions(
        {
          id_country: selectedCountryId.value,
          level: divisionLevel,
        },
        { skipGlobalAlert },
      );
      return res.data || [];
    },
    enabled: computed(() => Boolean(selectedCountryId?.value)),
    staleTime: THIRTY_MINUTES_MS,
    retry: false,
  });

  return {
    countriesQuery,
    divisionsQuery,
  };
}
