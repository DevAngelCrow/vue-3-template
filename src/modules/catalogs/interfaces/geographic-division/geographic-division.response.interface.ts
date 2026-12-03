import type { CountryResponse } from '../country.response.interface';
import type { GeographicDivisionTypeSimple } from './geographic-division.type.interface';
import type { GeographicDivisionParent } from './geographic-division.parent.interface';
import type { GeographicDivisionTypeStatus } from '../geographic-division-type/geographic-division-type.status.interface';

export interface GeographicDivisionResponse {
  id: string;
  name: string;
  description: string;
  id_country: string;
  id_type: string;
  id_parent?: string;
  active: boolean;
  type: GeographicDivisionTypeSimple;
  country: CountryResponse;
  parent?: GeographicDivisionParent;
  status: GeographicDivisionTypeStatus;
}
